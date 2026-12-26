"""Idempotent, secret-free migration tool for public SkillCurrent job sources and listings.

Never exports or modifies user accounts, passwords, refresh tokens, career targets, or learning plans.
Deduplicates strictly using content_hash, (source_id, external_id), and source_url.

Usage examples (run from repo root or backend/):
  # Export all public sources + listings from local PostgreSQL into gitignored backups/
  .venv/Scripts/python.exe backend/scripts/migrate_listings.py --export-json backups/public_listings.json

  # Dry-run import into production PostgreSQL (pass URL via env var, never commit it)
  $env:TARGET_DATABASE_URL="postgresql+psycopg://..."
  .venv/Scripts/python.exe backend/scripts/migrate_listings.py --import-json backups/public_listings.json --target-env TARGET_DATABASE_URL --dry-run

  # Perform the actual idempotent import and recompute derived analytics
  .venv/Scripts/python.exe backend/scripts/migrate_listings.py --import-json backups/public_listings.json --target-env TARGET_DATABASE_URL
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

from sqlalchemy import create_engine, event, func, select
from sqlalchemy.orm import Session, sessionmaker

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import Base, build_engine_kwargs, parse_database_url  # noqa: E402
from app.models import ExtractedSkill, JobListing, JobSource, Skill  # noqa: E402
from app.services import ingest  # noqa: E402


def _make_session_factory(database_url: str, *, create_tables: bool = True):
    target, meta = parse_database_url(database_url)
    kwargs = build_engine_kwargs(meta, serverless=False)
    engine = create_engine(target, **kwargs)
    if meta.get("connection_mode") != "sqlite":
        @event.listens_for(engine, "connect")
        def _set_search_path(dbapi_connection, _connection_record) -> None:
            with dbapi_connection.cursor() as cursor:
                cursor.execute("SET search_path TO public")
            dbapi_connection.commit()
    if create_tables:
        Base.metadata.create_all(bind=engine)
    return engine, sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def _read_db_url(explicit_url: str | None, env_name: str) -> str:
    if explicit_url:
        return explicit_url.strip()
    env_val = os.getenv(env_name, "").strip()
    if env_val:
        return env_val
    dotenv_path = BACKEND_DIR / ".env"
    if env_name == "DATABASE_URL" and dotenv_path.is_file():
        for line in dotenv_path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            if k.strip() == "DATABASE_URL":
                return v.strip()
    raise SystemExit(f"Missing database URL. Set {env_name} in the environment or pass it explicitly.")


def _serialize_date(value: date | datetime | None) -> str | None:
    if value is None:
        return None
    return value.isoformat()


def export_payload(db: Session, *, real_only: bool = False) -> dict[str, Any]:
    sources = db.scalars(select(JobSource).order_by(JobSource.id)).all()
    if real_only:
        sources = [s for s in sources if s.data_kind != "sample"]
    source_ids = {s.id for s in sources}

    listings_stmt = select(JobListing).where(JobListing.source_id.in_(source_ids)).order_by(JobListing.id)
    if real_only:
        listings_stmt = listings_stmt.where(JobListing.is_sample.is_(False))
    listings = db.scalars(listings_stmt).all() if source_ids else []
    source_name_by_id = {s.id: s.source_name for s in sources}

    return {
        "schema_version": 1,
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "real_only": real_only,
        "sources": [
            {
                "source_name": s.source_name,
                "source_type": s.source_type,
                "data_kind": s.data_kind,
                "description": s.description,
                "adapter": s.adapter,
                "endpoint_url": s.endpoint_url,
                "enabled": bool(s.enabled),
            }
            for s in sources
        ],
        "listings": [
            {
                "source_name": source_name_by_id[j.source_id],
                "external_id": j.external_id,
                "title": j.title,
                "role": j.role,
                "company": j.company,
                "location": j.location,
                "description": j.description,
                "experience_level": j.experience_level,
                "employment_type": j.employment_type,
                "posted_at": _serialize_date(j.posted_at),
                "source_url": j.source_url,
                "metadata": json.loads(j.extra_metadata) if j.extra_metadata else None,
                "is_sample": bool(j.is_sample),
                "content_hash": j.content_hash,
            }
            for j in listings
        ],
    }


def import_payload(db: Session, payload: dict[str, Any], *, dry_run: bool = False) -> dict[str, Any]:
    sources_in = payload.get("sources") or []
    listings_in = payload.get("listings") or []

    source_counts: dict[str, dict[str, int]] = {}
    total_imported = 0
    total_skipped = 0
    total_rejected = 0
    total_skills = 0

    existing_before = int(db.scalar(select(func.count()).select_from(JobListing)) or 0)
    real_before = int(db.scalar(select(func.count()).select_from(JobListing).where(JobListing.is_sample.is_(False))) or 0)

    if dry_run:
        existing_hashes = set(db.scalars(select(JobListing.content_hash)).all())
        existing_urls = set(
            u for u in db.scalars(select(JobListing.source_url).where(JobListing.source_url.is_not(None))).all() if u
        )
        source_map = {s.source_name: s.id for s in db.scalars(select(JobSource)).all()}
        existing_pairs = set(db.execute(select(JobListing.source_id, JobListing.external_id)).all())

        for row in listings_in:
            sname = row["source_name"]
            bucket = source_counts.setdefault(sname, {"would_import": 0, "would_skip": 0})
            chash = row.get("content_hash") or ingest.content_hash(
                row.get("title", ""), row.get("company"), row.get("description", "")
            )
            ext_id = str(row.get("external_id") or "")
            surl = row.get("source_url") or None
            sid = source_map.get(sname)
            dup = (
                chash in existing_hashes
                or (sid is not None and (sid, ext_id) in existing_pairs)
                or (surl is not None and surl in existing_urls)
            )
            if dup:
                bucket["would_skip"] += 1
                total_skipped += 1
            else:
                bucket["would_import"] += 1
                existing_hashes.add(chash)
                if surl:
                    existing_urls.add(surl)
                total_imported += 1

        return {
            "dry_run": True,
            "existing_before": existing_before,
            "real_before": real_before,
            "payload_listings": len(listings_in),
            "would_import": total_imported,
            "would_skip_duplicates": total_skipped,
            "projected_total": existing_before + total_imported,
            "by_source": source_counts,
        }

    ingest.ensure_taxonomy(db)
    skill_map = ingest.skill_lookup(db)

    source_records: dict[str, JobSource] = {}
    for src in sources_in:
        record = ingest.get_or_create_source(
            db,
            src["source_name"],
            source_type=src.get("source_type", "api"),
            data_kind=src.get("data_kind", "real"),
            description=src.get("description"),
        )
        if src.get("adapter") and not record.adapter:
            record.adapter = src["adapter"]
        if src.get("endpoint_url") and not record.endpoint_url:
            record.endpoint_url = src["endpoint_url"]
        if "enabled" in src:
            record.enabled = bool(src["enabled"])
        source_records[record.source_name] = record
    db.commit()

    grouped: dict[str, list[dict[str, Any]]] = {}
    for row in listings_in:
        grouped.setdefault(row["source_name"], []).append(row)

    now = datetime.now(timezone.utc)
    for sname, rows in grouped.items():
        source = source_records.get(sname)
        if source is None:
            source = ingest.get_or_create_source(db, sname, source_type="api", data_kind="real")
            source_records[sname] = source
            db.commit()

        imported = skipped = rejected = extracted_count = 0
        for row in rows:
            title = (row.get("title") or "").strip()
            description = (row.get("description") or "").strip()
            if not title or not description:
                rejected += 1
                continue
            source_url = (row.get("source_url") or None)
            external_id = str(row.get("external_id") or "")[:160]
            chash = row.get("content_hash") or ingest.content_hash(title, row.get("company"), description)
            if ingest.job_exists(db, source.id, external_id, chash, source_url):
                skipped += 1
                continue

            posted_raw = row.get("posted_at")
            posted_at = date.fromisoformat(posted_raw[:10]) if isinstance(posted_raw, str) and posted_raw else None
            metadata = row.get("metadata")
            job = JobListing(
                source_id=source.id,
                external_id=external_id,
                title=title[:200],
                role=row.get("role"),
                company=row.get("company") or None,
                location=row.get("location") or None,
                description=description,
                experience_level=row.get("experience_level") or None,
                employment_type=row.get("employment_type") or None,
                posted_at=posted_at,
                source_url=source_url,
                collected_at=now,
                extra_metadata=json.dumps(metadata) if metadata is not None else None,
                is_sample=bool(row.get("is_sample", source.data_kind == "sample")),
                content_hash=chash,
            )
            db.add(job)
            db.flush()
            extracted_count += ingest.extract_for_job(db, job, skill_map)
            imported += 1

        source.last_imported_at = now
        source.status = "ready"
        db.commit()

        source_counts[sname] = {"imported": imported, "skipped_duplicates": skipped, "rejected": rejected}
        total_imported += imported
        total_skipped += skipped
        total_rejected += rejected
        total_skills += extracted_count

    if total_imported > 0:
        ingest.recompute_derived(db)

    total_after = int(db.scalar(select(func.count()).select_from(JobListing)) or 0)
    real_after = int(db.scalar(select(func.count()).select_from(JobListing).where(JobListing.is_sample.is_(False))) or 0)
    unique_skills = int(db.scalar(select(func.count(func.distinct(ExtractedSkill.skill_id)))) or 0)
    roles_count = int(db.scalar(select(func.count(func.distinct(JobListing.role))).where(JobListing.role.is_not(None))) or 0)

    return {
        "dry_run": False,
        "existing_before": existing_before,
        "real_before": real_before,
        "imported": total_imported,
        "skipped_duplicates": total_skipped,
        "rejected": total_rejected,
        "skills_extracted": total_skills,
        "total_after": total_after,
        "real_after": real_after,
        "sample_after": total_after - real_after,
        "unique_skills": unique_skills,
        "roles_analysed": roles_count,
        "by_source": source_counts,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Export/import public SkillCurrent job listings safely.")
    parser.add_argument("--source-env", default="DATABASE_URL", help="Env var holding source DB URL.")
    parser.add_argument("--target-env", default="TARGET_DATABASE_URL", help="Env var holding target DB URL.")
    parser.add_argument("--export-json", type=Path, help="Export public listings to a JSON file.")
    parser.add_argument("--import-json", type=Path, help="Import public listings from a JSON file.")
    parser.add_argument("--real-only", action="store_true", help="Exclude synthetic sample rows during export.")
    parser.add_argument("--dry-run", action="store_true", help="Report what would be imported without writing.")
    args = parser.parse_args()

    if not args.export_json and not args.import_json:
        parser.error("Specify --export-json, --import-json, or both.")

    payload: dict[str, Any] | None = None
    if args.export_json:
        src_url = _read_db_url(None, args.source_env)
        src_engine, SrcSession = _make_session_factory(src_url, create_tables=False)
        try:
            with SrcSession() as db:
                payload = export_payload(db, real_only=args.real_only)
        finally:
            src_engine.dispose()
        args.export_json.parent.mkdir(parents=True, exist_ok=True)
        args.export_json.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
        print(
            json.dumps(
                {
                    "exported_file": str(args.export_json),
                    "sources": len(payload["sources"]),
                    "listings": len(payload["listings"]),
                    "real_only": payload["real_only"],
                },
                indent=2,
            )
        )

    if args.import_json:
        if payload is None:
            payload = json.loads(args.import_json.read_text(encoding="utf-8"))
        dst_url = _read_db_url(None, args.target_env)
        dst_engine, DstSession = _make_session_factory(dst_url, create_tables=not args.dry_run)
        try:
            with DstSession() as db:
                report = import_payload(db, payload, dry_run=args.dry_run)
        finally:
            dst_engine.dispose()
        print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
