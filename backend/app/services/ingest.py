"""Data ingestion: taxonomy seeding, sample data, CSV import, extraction, snapshots."""
from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone

from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from ..models import (
    ExtractedSkill,
    IngestionRun,
    JobListing,
    JobSource,
    RoleSkillRequirement,
    Skill,
    SkillAlias,
    SkillDemandSnapshot,
    SkillRelationship,
)
from ..nlp.extractor import clean_text, extract_skills, extractor_engine_name
from ..nlp.sample_data import generate_sample_jobs
from ..nlp.taxonomy import ROLES, SKILLS, map_title_to_role

SAMPLE_SOURCE_NAME = "SkillCurrent Synthetic Sample"
CSV_SOURCE_NAME = "CSV Upload (user provided)"


def content_hash(title: str, company: str | None, description: str) -> str:
    """Hash of the identifying fields, used to block duplicate listings."""
    raw = f"{(title or '').strip().lower()}|{(company or '').strip().lower()}|{clean_text(description)[:4000].lower()}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def expected_taxonomy_counts() -> tuple[int, int]:
    """Return (expected_skills, expected_unique_aliases) for the curated taxonomy."""
    canonical_lower = {spec.name.lower() for spec in SKILLS}
    seen_aliases: set[str] = set()
    for spec in SKILLS:
        for alias in sorted({*spec.aliases, *spec.weak}):
            lowered = alias.lower()
            if lowered == spec.name.lower() or lowered in seen_aliases:
                continue
            # Keep semantics identical to ensure_taxonomy (existing alias set skips duplicates).
            seen_aliases.add(lowered)
    _ = canonical_lower
    return len(SKILLS), len(seen_aliases)


def ensure_taxonomy(db: Session) -> int:
    """Insert or update the curated skill catalogue and its aliases in bulk.

    Preserves all existing skills and aliases. Uses at most two SELECT queries
    and batched inserts instead of per-skill/per-alias round-trips so cold starts
    against remote PostgreSQL remain fast and concurrency-safe.
    """
    existing_skills = {s.canonical_name: s for s in db.scalars(select(Skill)).all()}
    new_skills: list[Skill] = []
    updated = False

    for spec in SKILLS:
        skill = existing_skills.get(spec.name)
        if skill is None:
            skill = Skill(canonical_name=spec.name, category=spec.category, difficulty=spec.difficulty)
            existing_skills[spec.name] = skill
            new_skills.append(skill)
        elif skill.category != spec.category or skill.difficulty != spec.difficulty:
            skill.category = spec.category
            skill.difficulty = spec.difficulty
            updated = True

    if new_skills:
        db.add_all(new_skills)
        db.flush()

    existing_aliases = set(db.scalars(select(SkillAlias.alias)).all())
    new_aliases: list[SkillAlias] = []
    for spec in SKILLS:
        skill = existing_skills[spec.name]
        for alias in sorted({*spec.aliases, *spec.weak}):
            lowered = alias.lower()
            if lowered == spec.name.lower() or lowered in existing_aliases:
                continue
            existing_aliases.add(lowered)
            new_aliases.append(SkillAlias(skill_id=skill.id, alias=lowered))

    if new_aliases:
        db.add_all(new_aliases)

    if new_skills or new_aliases or updated:
        db.commit()
    return len(new_skills)


def get_or_create_source(db: Session, name: str, source_type: str, data_kind: str,
                         description: str | None = None) -> JobSource:
    source = db.scalar(select(JobSource).where(JobSource.source_name == name))
    if source is None:
        source = JobSource(source_name=name, source_type=source_type, data_kind=data_kind,
                           description=description, status="ready")
        db.add(source)
        db.flush()
    return source


def job_exists(db: Session, source_id: int, external_id: str, hash_value: str,
               source_url: str | None = None) -> bool:
    conditions = [
        JobListing.content_hash == hash_value,
        (JobListing.source_id == source_id) & (JobListing.external_id == external_id),
    ]
    if source_url:
        conditions.append(JobListing.source_url == source_url)
    duplicate = db.scalar(
        select(func.count()).select_from(JobListing).where(or_(*conditions))
    )
    return bool(duplicate)


def extract_for_job(db: Session, job: JobListing, skill_map: dict[str, Skill]) -> int:
    """Run the NLP pipeline for one listing and store the extracted skills."""
    results = extract_skills(job.description)
    count = 0
    for result in results:
        skill = skill_map.get(result.skill_name)
        if skill is None:
            continue
        db.add(
            ExtractedSkill(
                job_id=job.id,
                skill_id=skill.id,
                original_phrase=result.original_phrase[:160],
                confidence=round(result.confidence, 3),
                method=result.method,
            )
        )
        count += 1
    job.extraction_done = True
    job.role = job.role or map_title_to_role(job.title)
    return count


def skill_lookup(db: Session) -> dict[str, Skill]:
    return {s.canonical_name: s for s in db.scalars(select(Skill)).all()}


def ingest_job_rows(db: Session, rows: list[dict], source: JobSource) -> dict:
    """Insert job rows, run skill extraction and refresh derived tables."""
    skills = skill_lookup(db)
    imported = skipped = rejected = skills_found = 0
    reasons: list[str] = []
    now = datetime.now(timezone.utc)

    for row in rows:
        title = (row.get("title") or "").strip()
        description = (row.get("description") or "").strip()
        if not title or not description:
            rejected += 1
            reasons.append("Missing job title or description")
            continue
        if len(description) < 40:
            rejected += 1
            reasons.append("Description too short to analyse")
            continue
        if len(title) > 200:
            title = title[:200]
        source_url = (row.get("source_url") or None)
        if source_url is not None:
            source_url = str(source_url).strip() or None
            if source_url and not source_url.lower().startswith(("http://", "https://")):
                rejected += 1
                reasons.append(f"Invalid source URL for '{title}'")
                continue

        external_id = str(row.get("external_id") or hashlib.md5(f"{title}{description[:60]}".encode()).hexdigest()[:16])
        external_id = external_id[:160]
        hash_value = content_hash(title, row.get("company"), description)
        if job_exists(db, source.id, external_id, hash_value, source_url):
            skipped += 1
            source.duplicates_blocked = (source.duplicates_blocked or 0) + 1
            continue

        posted_at = row.get("posted_at")
        if isinstance(posted_at, str):
            try:
                posted_at = datetime.fromisoformat(posted_at.strip().replace("/", "-")).date()
            except ValueError:
                rejected += 1
                reasons.append(f"Invalid posted date for '{title}'")
                continue
        metadata = row.get("metadata")
        metadata_json = json.dumps(metadata) if metadata is not None else None
        job = JobListing(
            source_id=source.id,
            external_id=external_id,
            title=title,
            role=map_title_to_role(title),
            company=(row.get("company") or None),
            location=(row.get("location") or None),
            description=clean_text(description),
            experience_level=(row.get("experience_level") or None),
            employment_type=(str(row.get("employment_type"))[:40] if row.get("employment_type") else None),
            posted_at=posted_at,
            source_url=source_url,
            collected_at=now,
            extra_metadata=metadata_json,
            is_sample=(source.data_kind == "sample"),
            content_hash=hash_value,
        )
        db.add(job)
        db.flush()
        skills_found += extract_for_job(db, job, skills)
        imported += 1

    source.last_imported_at = now
    source.status = "ready"
    db.commit()
    if imported:
        recompute_derived(db)
    return {
        "imported": imported,
        "skipped_duplicates": skipped,
        "rejected": rejected,
        "rejected_reasons": reasons[:10],
        "source": source.source_name,
        "extraction_engine": extractor_engine_name(),
        "skills_extracted": skills_found,
    }


def seed_sample_dataset(db: Session, *, months: int = 12, per_month: int = 20) -> dict:
    """Load the labelled synthetic sample dataset (idempotent)."""
    ensure_taxonomy(db)
    source = get_or_create_source(
        db,
        SAMPLE_SOURCE_NAME,
        source_type="sample",
        data_kind="sample",
        description="Synthetic sample of generated job listings used to demonstrate the platform. "
                    "Not live market data.",
    )
    rows = [
        {
            "external_id": j.external_id,
            "title": j.title,
            "company": j.company,
            "location": j.location,
            "description": j.description,
            "posted_at": j.posted_at,
            "experience_level": j.experience_level,
            "employment_type": j.employment_type,
            "source_url": "https://example.com/sample-job/" + j.external_id,
        }
        for j in generate_sample_jobs(months=months, per_month=per_month)
    ]
    return ingest_job_rows(db, rows, source)


def recompute_derived(db: Session) -> None:
    """Rebuild demand snapshots, role requirements and co-occurrence relations."""
    from ..analytics.engine import build_relationships, build_role_requirements, build_snapshots

    build_snapshots(db)
    build_role_requirements(db)
    build_relationships(db)
    db.commit()


def list_roles_with_data(db: Session) -> list[str]:
    rows = db.scalars(select(JobListing.role).where(JobListing.role.is_not(None)).distinct()).all()
    ordered = [r for r in ROLES if r in set(rows)]
    ordered += sorted(r for r in set(rows) if r and r not in ordered)
    return ordered


def clear_listing_data(db: Session) -> None:
    """Remove all listings and derived analytics (used by the admin reset action)."""
    db.execute(delete(ExtractedSkill))
    db.execute(delete(SkillRelationship))
    db.execute(delete(SkillDemandSnapshot))
    db.execute(delete(RoleSkillRequirement))
    db.execute(delete(JobListing))
    db.commit()


def run_ingestion(db: Session, source: JobSource, config: dict | None = None) -> dict:
    """Fetch data from an adapter-backed source, ingest it and record a run log."""
    from .adapters import fetch as fetch_rows

    from .adapters import ADAPTERS

    adapter = source.adapter or source.source_type
    if adapter not in ("csv", "sample") and adapter not in ADAPTERS:
        raise ValueError(f"Source '{source.source_name}' has no usable adapter")

    run = IngestionRun(
        source_id=source.id,
        adapter=adapter,
        status="running",
        started_at=datetime.now(timezone.utc),
    )
    db.add(run)
    db.commit()
    db.refresh(run)

    source.status = "processing"
    db.commit()

    try:
        if adapter in ("csv", "sample"):
            rows = []
        else:
            cfg = {}
            if source.config_json:
                try:
                    cfg = json.loads(source.config_json)
                except json.JSONDecodeError:
                    cfg = {}
            if config:
                cfg.update(config)
            rows = fetch_rows(adapter, cfg)

        summary = ingest_job_rows(db, rows, source) if rows else {
            "imported": 0, "skipped_duplicates": 0, "rejected": 0,
            "rejected_reasons": [], "source": source.source_name,
            "extraction_engine": extractor_engine_name(), "skills_extracted": 0,
        }

        run.status = "success"
        run.imported = summary.get("imported", 0)
        run.skipped_duplicates = summary.get("skipped_duplicates", 0)
        run.rejected = summary.get("rejected", 0)
        run.skills_extracted = summary.get("skills_extracted", 0)
        run.details = json.dumps(summary.get("rejected_reasons", []))
        source.status = "ready"
        source.last_error = None
    except Exception as exc:  # pragma: no cover - network/runtime failures
        db.rollback()
        run = db.get(IngestionRun, run.id)
        run.status = "error"
        run.error = str(exc)
        source.status = "error"
        source.last_error = str(exc)
        db.commit()
        raise

    run.finished_at = datetime.now(timezone.utc)
    db.commit()
    return summary
