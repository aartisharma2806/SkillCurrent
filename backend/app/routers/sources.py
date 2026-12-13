"""Data sources and data quality endpoints."""
from __future__ import annotations

import json
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..analytics import engine
from ..database import get_db
from ..deps import get_current_user, require_admin
from ..models import IngestionRun, JobListing, JobSource, User
from ..schemas import IngestionRunOut, SourceCreate, SourceOut, SourceUpdate
from ..services import adapters, ingest as ingest_service

router = APIRouter(tags=["sources"])


def _source_payload(source: JobSource, db: Session) -> dict:
    count = db.scalar(select(func.count()).select_from(JobListing).where(JobListing.source_id == source.id)) or 0
    bounds = db.execute(
        select(func.min(JobListing.posted_at), func.max(JobListing.posted_at))
        .where(JobListing.source_id == source.id)
    ).first()
    missing_ids = db.scalar(
        select(func.count()).select_from(JobListing).where(
            JobListing.source_id == source.id,
            JobListing.location.is_(None),
        )
    )
    return {
        "id": source.id,
        "source_name": source.source_name,
        "source_type": source.source_type,
        "status": source.status,
        "data_kind": source.data_kind,
        "description": source.description,
        "adapter": source.adapter,
        "endpoint_url": source.endpoint_url,
        "enabled": source.enabled,
        "record_count": int(count),
        "last_imported_at": source.last_imported_at,
        "duplicates_blocked": source.duplicates_blocked,
        "posted_range": {
            "from": bounds[0].isoformat() if bounds and bounds[0] else None,
            "to": bounds[1].isoformat() if bounds and bounds[1] else None,
        },
        "quality": {"missing_location": int(missing_ids or 0)},
    }


@router.get("/sources")
def list_sources(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    sources = db.scalars(select(JobSource).order_by(JobSource.source_name)).all()
    items = [_source_payload(source, db) for source in sources]
    return {"sources": items, "quality": engine.quality_report(db)}


@router.get("/sources/adapters")
def list_adapters(_: User = Depends(get_current_user)):
    return {"adapters": adapters.available_adapters()}


@router.post("/sources", status_code=status.HTTP_201_CREATED)
def create_source(
    payload: SourceCreate,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin),
):
    if payload.adapter not in adapters.available_adapters() and payload.adapter not in ("csv", "sample"):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Unknown adapter")
    source = ingest_service.get_or_create_source(
        db,
        payload.source_name,
        source_type=payload.source_type,
        data_kind=payload.data_kind,
        description=payload.description,
    )
    source.adapter = payload.adapter
    source.endpoint_url = payload.endpoint_url
    source.config_json = json.dumps(payload.config) if payload.config is not None else None
    source.enabled = True
    db.commit()
    return _source_payload(source, db)


@router.put("/sources/{source_id}")
def update_source(
    source_id: int,
    payload: SourceUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    source = db.get(JobSource, source_id)
    if source is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source not found")
    if payload.description is not None:
        source.description = payload.description
    if payload.adapter is not None:
        if payload.adapter not in adapters.available_adapters() and payload.adapter not in ("csv", "sample"):
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Unknown adapter")
        source.adapter = payload.adapter
    if payload.endpoint_url is not None:
        source.endpoint_url = payload.endpoint_url
    if payload.config is not None:
        source.config_json = json.dumps(payload.config)
    if payload.enabled is not None:
        source.enabled = payload.enabled
    db.commit()
    return _source_payload(source, db)


@router.post("/sources/{source_id}/import")
def import_source(
    source_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    source = db.get(JobSource, source_id)
    if source is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source not found")
    if not source.enabled:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Source is disabled")
    if not source.adapter:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Source has no adapter configured")
    try:
        summary = ingest_service.run_ingestion(db, source)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=f"Import failed: {exc}") from None
    return summary


@router.get("/sources/{source_id}/runs", response_model=list[IngestionRunOut])
def list_runs(
    source_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    source = db.get(JobSource, source_id)
    if source is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source not found")
    runs = db.scalars(
        select(IngestionRun).where(IngestionRun.source_id == source_id).order_by(IngestionRun.started_at.desc())
    ).all()
    return [
        {
            "id": r.id,
            "source_id": r.source_id,
            "adapter": r.adapter,
            "status": r.status,
            "started_at": r.started_at,
            "finished_at": r.finished_at,
            "imported": r.imported,
            "skipped_duplicates": r.skipped_duplicates,
            "rejected": r.rejected,
            "skills_extracted": r.skills_extracted,
            "error": r.error,
            "details": r.details,
        }
        for r in runs
    ]


@router.post("/sources/{source_id}/reprocess")
def reprocess_source(source_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    source = db.get(JobSource, source_id)
    if source is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source not found")
    from sqlalchemy import delete

    from ..models import ExtractedSkill

    source.status = "processing"
    db.commit()
    listings = db.scalars(select(JobListing).where(JobListing.source_id == source.id)).all()
    skill_map = ingest_service.skill_lookup(db)
    total = 0
    for job in listings:
        db.execute(delete(ExtractedSkill).where(ExtractedSkill.job_id == job.id))
        total += ingest_service.extract_for_job(db, job, skill_map)
    source.status = "ready"
    db.commit()
    ingest_service.recompute_derived(db)
    return {"source": source.source_name, "listings": len(listings), "skills_extracted": total}
