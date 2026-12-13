"""Job listing endpoints: explorer, import, extraction."""
from __future__ import annotations

import csv
import io
from datetime import datetime

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user, require_admin
from ..models import ExtractedSkill, JobListing, JobSource, Skill, User
from ..nlp.extractor import extractor_engine_name
from ..schemas import ImportSummary, JobDetailOut, JobListResponse, JobOut
from ..services import ingest as ingest_service

router = APIRouter(tags=["jobs"])


def _job_out(job: JobListing, skills: list[str], source_name: str | None) -> dict:
    return {
        "id": job.id,
        "title": job.title,
        "role": job.role,
        "company": job.company,
        "location": job.location,
        "experience_level": job.experience_level,
        "employment_type": job.employment_type,
        "posted_at": job.posted_at,
        "collected_at": job.collected_at,
        "source_url": job.source_url,
        "is_sample": job.is_sample,
        "source_name": source_name,
        "extraction_done": job.extraction_done,
        "skills": skills,
    }


@router.get("/jobs", response_model=JobListResponse)
def list_jobs(
    search: str | None = None,
    role: str | None = None,
    location: str | None = None,
    experience_level: str | None = None,
    source_id: int | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    sort: str = Query(default="latest"),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    stmt = select(JobListing, JobSource.source_name).join(JobSource, JobSource.id == JobListing.source_id)
    if search:
        pattern = f"%{search.lower()}%"
        stmt = stmt.where(or_(
            func.lower(JobListing.title).like(pattern),
            func.lower(JobListing.company).like(pattern),
            func.lower(JobListing.description).like(pattern),
        ))
    if role:
        stmt = stmt.where(JobListing.role == role)
    if location:
        stmt = stmt.where(JobListing.location == location)
    if experience_level:
        stmt = stmt.where(JobListing.experience_level == experience_level)
    if source_id:
        stmt = stmt.where(JobListing.source_id == source_id)

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    order = JobListing.posted_at.desc() if sort == "latest" else JobListing.posted_at.asc()
    rows = db.execute(stmt.order_by(order).offset((page - 1) * page_size).limit(page_size)).all()

    job_ids = [job.id for job, _ in rows]
    skill_map: dict[int, list[str]] = {}
    if job_ids:
        for job_id, name in db.execute(
            select(ExtractedSkill.job_id, Skill.canonical_name)
            .join(Skill, Skill.id == ExtractedSkill.skill_id)
            .where(ExtractedSkill.job_id.in_(job_ids))
            .order_by(Skill.canonical_name)
        ).all():
            skill_map.setdefault(job_id, []).append(name)

    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": [_job_out(job, skill_map.get(job.id, []), source) for job, source in rows],
    }


@router.get("/jobs/filters")
def job_filters(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    roles = [r for (r,) in db.execute(
        select(JobListing.role).where(JobListing.role.is_not(None)).distinct().order_by(JobListing.role)
    ).all()]
    locations = [r for (r,) in db.execute(
        select(JobListing.location).where(JobListing.location.is_not(None)).distinct().order_by(JobListing.location)
    ).all()]
    levels = [r for (r,) in db.execute(
        select(JobListing.experience_level).where(JobListing.experience_level.is_not(None)).distinct()
    ).all()]
    return {"roles": roles, "locations": locations, "experience_levels": levels}


@router.get("/jobs/{job_id}", response_model=JobDetailOut)
def job_detail(job_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    row = db.execute(
        select(JobListing, JobSource.source_name)
        .join(JobSource, JobSource.id == JobListing.source_id)
        .where(JobListing.id == job_id)
    ).first()
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job listing not found")
    job, source_name = row
    extracted = db.execute(
        select(ExtractedSkill, Skill).join(Skill, Skill.id == ExtractedSkill.skill_id)
        .where(ExtractedSkill.job_id == job.id).order_by(ExtractedSkill.confidence.desc())
    ).all()
    payload = _job_out(job, [skill.canonical_name for _, skill in extracted], source_name)
    payload["description"] = job.description
    payload["extracted"] = [
        {"skill_id": skill.id, "skill_name": skill.canonical_name, "category": skill.category,
         "original_phrase": ex.original_phrase, "confidence": round(ex.confidence, 3), "method": ex.method}
        for ex, skill in extracted
    ]
    return payload


@router.post("/jobs/{job_id}/extract-skills")
def re_extract(job_id: int, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    job = db.get(JobListing, job_id)
    if job is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job listing not found")
    from sqlalchemy import delete

    db.execute(delete(ExtractedSkill).where(ExtractedSkill.job_id == job.id))
    skill_map = {s.canonical_name: s for s in db.scalars(select(Skill)).all()}
    count = ingest_service.extract_for_job(db, job, skill_map)
    db.commit()
    ingest_service.recompute_derived(db)
    return {"job_id": job.id, "skills_extracted": count, "engine": extractor_engine_name()}


@router.post("/jobs/import", response_model=ImportSummary)
async def import_jobs(
    file: UploadFile = File(...),
    source_name: str = Form(default=ingest_service.CSV_SOURCE_NAME),
    db: Session = Depends(get_db),
    user: User = Depends(require_admin),
):
    """Import listings from a CSV file. Required columns: title, description."""
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Upload a .csv file")
    raw = await file.read()
    if len(raw) > 5_000_000:
        raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="CSV must be under 5 MB")
    try:
        text = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="CSV must be UTF-8") from None
    reader = csv.DictReader(io.StringIO(text))
    if not reader.fieldnames or "title" not in [f.strip().lower() for f in reader.fieldnames]:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="CSV needs a header row with at least a 'title' and a 'description' column",
        )
    rows = []
    for raw_row in reader:
        row = {str(k).strip().lower(): (v.strip() if isinstance(v, str) else v) for k, v in raw_row.items() if k}
        rows.append(row)
        if len(rows) >= 5000:
            break
    if not rows:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="CSV has no data rows")

    source = ingest_service.get_or_create_source(
        db, source_name, source_type="csv", data_kind="user_csv",
        description=f"Listings uploaded by {user.email} at {datetime.utcnow().isoformat(timespec='seconds')}Z.",
    )
    source.adapter = "csv"
    db.commit()
    summary = ingest_service.ingest_job_rows(db, rows, source)
    from ..models import IngestionRun
    from datetime import timezone

    run = IngestionRun(
        source_id=source.id,
        adapter="csv",
        status="success",
        started_at=datetime.now(timezone.utc),
        finished_at=datetime.now(timezone.utc),
        imported=summary.get("imported", 0),
        skipped_duplicates=summary.get("skipped_duplicates", 0),
        rejected=summary.get("rejected", 0),
        skills_extracted=summary.get("skills_extracted", 0),
        details=str(summary.get("rejected_reasons", [])),
    )
    db.add(run)
    db.commit()
    return summary


@router.post("/jobs/reseed-sample")
def reseed_sample(db: Session = Depends(get_db), user: User = Depends(require_admin)):
    """Reload the labelled synthetic sample dataset (idempotent)."""
    summary = ingest_service.seed_sample_dataset(db)
    return {"status": "ok", "summary": summary}
