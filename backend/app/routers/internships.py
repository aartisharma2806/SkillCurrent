"""Real internship discovery, saved opportunities, application tracking, and unified feed."""
from __future__ import annotations

import hmac
import json
from datetime import date, datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .. import config
from ..database import get_db
from ..deps import get_current_user, get_optional_user
from ..models import (
    ExtractedSkill,
    Internship,
    JobListing,
    JobSource,
    SavedInternship,
    SavedJob,
    Skill,
    SkillProgressEvent,
    User,
    UserSkill,
)
from ..schemas import APPLICATION_STATUSES, InternshipDetailOut, InternshipListResponse, TrackingUpdate
from ..services import internships as internship_service

router = APIRouter(tags=["internships"])


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _decode_skills(raw: str | None) -> list[str]:
    if not raw:
        return []
    try:
        data = json.loads(raw)
        return [str(x) for x in data if isinstance(x, str)]
    except (TypeError, ValueError):
        return []


def _user_skill_names(db: Session, user: User | None) -> set[str]:
    if user is None:
        return set()
    rows = db.execute(
        select(Skill.canonical_name)
        .join(UserSkill, UserSkill.skill_id == Skill.id)
        .where(UserSkill.user_id == user.id)
    ).all()
    return {name for (name,) in rows}


def _compute_match(item_skills: list[str], user_skills: set[str], preferred_role: str | None, title: str, category: str) -> tuple[list[str], str | None]:
    if not user_skills and not preferred_role:
        return [], None
    matched = [s for s in item_skills if s in user_skills]
    reasons: list[str] = []
    if matched:
        reasons.append(f"Matches {len(matched)} saved skill{'s' if len(matched) != 1 else ''}: {', '.join(matched[:4])}")
    if preferred_role:
        pr = preferred_role.lower()
        if any(tok in f"{title} {category}".lower() for tok in pr.split() if len(tok) > 3):
            reasons.append(f"Aligns with target role ({preferred_role})")
    return matched, " · ".join(reasons) if reasons else None


def _internship_payload(
    rec: Internship,
    saved: SavedInternship | None = None,
    user_skills: set[str] | None = None,
    preferred_role: str | None = None,
    include_description: bool = False,
) -> dict[str, Any]:
    skills = _decode_skills(rec.skills_json)
    matched, reason = _compute_match(skills, user_skills or set(), preferred_role, rec.title, rec.category)
    payload: dict[str, Any] = {
        "id": rec.id,
        "title": rec.title,
        "company": rec.company,
        "company_logo": rec.company_logo,
        "category": rec.category,
        "skills": skills,
        "eligibility": rec.eligibility,
        "is_paid": rec.is_paid,
        "stipend_text": rec.stipend_text,
        "stipend_min": rec.stipend_min,
        "stipend_max": rec.stipend_max,
        "stipend_currency": rec.stipend_currency,
        "duration": rec.duration,
        "start_date": rec.start_date,
        "deadline": rec.deadline,
        "posted_at": rec.posted_at,
        "work_mode": rec.work_mode,
        "location": rec.location,
        "application_url": rec.application_url,
        "source_name": rec.source_name,
        "first_discovered_at": rec.first_discovered_at,
        "last_verified_at": rec.last_verified_at,
        "status": rec.status,
        "is_sample": rec.is_sample,
        "saved_status": saved.status if saved else None,
        "saved_notes": saved.notes if saved else None,
        "applied_at": saved.applied_at if saved else None,
        "matched_skills": matched,
        "match_reason": reason,
    }
    if include_description:
        payload["description"] = rec.description
    return payload


def internship_summary_counts(db: Session) -> dict[str, Any]:
    """Return aggregate real internship counts for public stats and dashboards."""
    today = date.today()
    active_q = select(func.count()).select_from(Internship).where(
        Internship.status == "active",
        or_(Internship.deadline.is_(None), Internship.deadline >= today),
    )
    active = int(db.scalar(active_q) or 0)
    sources = int(
        db.scalar(
            select(func.count(func.distinct(Internship.source_name))).where(Internship.status == "active")
        )
        or 0
    )
    last_verified = db.scalar(select(func.max(Internship.last_verified_at)))
    return {
        "active_internships": active,
        "internship_sources": sources,
        "last_verified_at": last_verified.isoformat() if isinstance(last_verified, datetime) else None,
    }


@router.get("/internships", response_model=InternshipListResponse)
def list_internships(
    search: str | None = None,
    category: str | None = None,
    work_mode: str | None = None,
    location: str | None = None,
    paid: str | None = None,  # "true" | "false" | "unknown"
    stipend_min: float | None = Query(default=None, ge=0),
    duration: str | None = None,
    skill: str | None = None,
    eligibility: str | None = None,
    deadline_before: str | None = None,
    status_filter: str = Query(default="active", alias="status"),
    sort: str = Query(default="latest"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=100),
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
):
    # If the production table has never been populated yet, safely bootstrap once from verified public APIs.
    if db.scalar(select(Internship.id).limit(1)) is None:
        internship_service.bootstrap_internships_if_empty(db)

    stmt = select(Internship)
    today = date.today()
    if status_filter == "active":
        stmt = stmt.where(
            Internship.status == "active",
            or_(Internship.deadline.is_(None), Internship.deadline >= today),
        )
    elif status_filter in {"expired", "closed"}:
        stmt = stmt.where(Internship.status == status_filter)
    # "all" shows everything.

    if search and search.strip():
        pat = f"%{search.strip().lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(Internship.title).like(pat),
                func.lower(func.coalesce(Internship.company, "")).like(pat),
                func.lower(func.coalesce(Internship.skills_json, "")).like(pat),
                func.lower(Internship.description).like(pat),
            )
        )
    if category:
        stmt = stmt.where(Internship.category == category)
    if work_mode:
        stmt = stmt.where(Internship.work_mode == work_mode)
    if location and location.strip():
        stmt = stmt.where(func.lower(func.coalesce(Internship.location, "")).like(f"%{location.strip().lower()}%"))
    if paid == "true":
        stmt = stmt.where(Internship.is_paid.is_(True))
    elif paid == "false":
        stmt = stmt.where(Internship.is_paid.is_(False))
    elif paid == "unknown":
        stmt = stmt.where(Internship.is_paid.is_(None))
    if stipend_min is not None:
        stmt = stmt.where(or_(Internship.stipend_min >= stipend_min, Internship.stipend_max >= stipend_min))
    if duration and duration.strip():
        stmt = stmt.where(func.lower(func.coalesce(Internship.duration, "")).like(f"%{duration.strip().lower()}%"))
    if skill and skill.strip():
        stmt = stmt.where(func.lower(func.coalesce(Internship.skills_json, "")).like(f"%{skill.strip().lower()}%"))
    if eligibility and eligibility.strip():
        stmt = stmt.where(func.lower(func.coalesce(Internship.eligibility, "")).like(f"%{eligibility.strip().lower()}%"))
    if deadline_before:
        try:
            cutoff = date.fromisoformat(deadline_before.strip())
            stmt = stmt.where(Internship.deadline.is_not(None), Internship.deadline <= cutoff)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="deadline_before must be YYYY-MM-DD",
            ) from None

    user_skills = _user_skill_names(db, user)
    saved_map: dict[int, SavedInternship] = {}
    if user is not None:
        for entry in db.scalars(select(SavedInternship).where(SavedInternship.user_id == user.id)).all():
            saved_map[entry.internship_id] = entry

    if sort == "match" and user_skills:
        all_rows = db.scalars(stmt).all()
        enriched = [
            _internship_payload(rec, saved_map.get(rec.id), user_skills, user.preferred_role if user else None)
            for rec in all_rows
        ]
        enriched.sort(
            key=lambda x: (
                len(x["matched_skills"]),
                1 if x["match_reason"] else 0,
                (x["posted_at"].toordinal() if x["posted_at"] else 0),
            ),
            reverse=True,
        )
        total = len(enriched)
        start = (page - 1) * page_size
        return {"total": total, "page": page, "page_size": page_size, "items": enriched[start : start + page_size]}

    total = int(db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)
    if sort == "deadline":
        order = (Internship.deadline.is_(None), Internship.deadline.asc(), Internship.posted_at.desc())
    elif sort == "oldest":
        order = (Internship.posted_at.asc(), Internship.id.asc())
    else:
        order = (Internship.posted_at.is_(None), Internship.posted_at.desc(), Internship.first_discovered_at.desc())

    rows = db.scalars(stmt.order_by(*order).offset((page - 1) * page_size).limit(page_size)).all()
    items = [
        _internship_payload(rec, saved_map.get(rec.id), user_skills, user.preferred_role if user else None)
        for rec in rows
    ]
    return {"total": total, "page": page, "page_size": page_size, "items": items}


@router.get("/internships/filters")
def internship_filters(db: Session = Depends(get_db)):
    today = date.today()
    rows = db.scalars(
        select(Internship).where(
            Internship.status == "active",
            or_(Internship.deadline.is_(None), Internship.deadline >= today),
        )
    ).all()
    categories = sorted({r.category for r in rows if r.category})
    locations = sorted({r.location for r in rows if r.location})[:40]
    work_modes = sorted({r.work_mode for r in rows if r.work_mode})
    eligibilities = sorted({r.eligibility for r in rows if r.eligibility})[:25]
    durations = sorted({r.duration for r in rows if r.duration})[:20]
    skill_counts: dict[str, int] = {}
    for r in rows:
        for s in _decode_skills(r.skills_json):
            skill_counts[s] = skill_counts.get(s, 0) + 1
    top_skills = [name for name, _ in sorted(skill_counts.items(), key=lambda kv: (-kv[1], kv[0]))[:30]]
    summary = internship_summary_counts(db)
    return {
        "categories": categories,
        "locations": locations,
        "work_modes": work_modes,
        "eligibilities": eligibilities,
        "durations": durations,
        "skills": top_skills,
        "sources": sorted({r.source_name for r in rows if r.source_name}),
        **summary,
    }


@router.get("/internships/saved")
def list_saved_internships(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(SavedInternship, Internship)
        .join(Internship, Internship.id == SavedInternship.internship_id)
        .where(SavedInternship.user_id == user.id)
        .order_by(SavedInternship.updated_at.desc())
    ).all()
    user_skills = _user_skill_names(db, user)
    items = [
        _internship_payload(rec, saved, user_skills, user.preferred_role)
        for saved, rec in rows
    ]
    return {"total": len(items), "items": items}


@router.get("/internships/{internship_id}", response_model=InternshipDetailOut)
def internship_detail(
    internship_id: int,
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
):
    rec = db.get(Internship, internship_id)
    if rec is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Internship not found")
    saved = None
    if user is not None:
        saved = db.scalar(
            select(SavedInternship).where(
                SavedInternship.user_id == user.id,
                SavedInternship.internship_id == internship_id,
            )
        )
    user_skills = _user_skill_names(db, user)
    return _internship_payload(rec, saved, user_skills, user.preferred_role if user else None, include_description=True)


@router.post("/internships/{internship_id}/save", status_code=status.HTTP_201_CREATED)
def save_internship(
    internship_id: int,
    payload: TrackingUpdate | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rec = db.get(Internship, internship_id)
    if rec is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Internship not found")
    next_status = (payload.status if payload and payload.status else "saved")
    if next_status not in APPLICATION_STATUSES:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid application status")

    existing = db.scalar(
        select(SavedInternship).where(
            SavedInternship.user_id == user.id,
            SavedInternship.internship_id == internship_id,
        )
    )
    if existing is None:
        existing = SavedInternship(
            user_id=user.id,
            internship_id=internship_id,
            status=next_status,
            notes=payload.notes if payload else None,
            applied_at=_utcnow() if next_status == "applied" else None,
        )
        db.add(existing)
        db.add(
            SkillProgressEvent(
                user_id=user.id,
                skill_id=None,
                skill_name=rec.title[:120],
                event_type="internship_applied" if next_status == "applied" else "internship_saved",
                detail=(rec.company or rec.source_name)[:280],
            )
        )
    else:
        existing.status = next_status
        if payload and payload.notes is not None:
            existing.notes = payload.notes
        if next_status == "applied" and existing.applied_at is None:
            existing.applied_at = _utcnow()
    db.commit()
    db.refresh(existing)
    return _internship_payload(rec, existing, _user_skill_names(db, user), user.preferred_role)


@router.patch("/internships/{internship_id}/tracking")
def update_internship_tracking(
    internship_id: int,
    payload: TrackingUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entry = db.scalar(
        select(SavedInternship).where(
            SavedInternship.user_id == user.id,
            SavedInternship.internship_id == internship_id,
        )
    )
    if entry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Saved internship not found")
    rec = db.get(Internship, internship_id)
    if rec is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Internship not found")

    prev_status = entry.status
    if payload.status is not None:
        if payload.status not in APPLICATION_STATUSES:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid application status")
        entry.status = payload.status
        if payload.status == "applied" and entry.applied_at is None:
            entry.applied_at = _utcnow()
        if payload.status == "applied" and prev_status != "applied":
            db.add(
                SkillProgressEvent(
                    user_id=user.id,
                    skill_id=None,
                    skill_name=rec.title[:120],
                    event_type="internship_applied",
                    detail=(rec.company or rec.source_name)[:280],
                )
            )
    if payload.notes is not None:
        entry.notes = payload.notes
    db.commit()
    db.refresh(entry)
    return _internship_payload(rec, entry, _user_skill_names(db, user), user.preferred_role)


@router.delete("/internships/{internship_id}/save", status_code=status.HTTP_204_NO_CONTENT)
def unsave_internship(
    internship_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entry = db.scalar(
        select(SavedInternship).where(
            SavedInternship.user_id == user.id,
            SavedInternship.internship_id == internship_id,
        )
    )
    if entry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Saved internship not found")
    db.delete(entry)
    db.commit()


# ---------- Saved Jobs (user-scoped) ----------
@router.get("/saved-jobs")
def list_saved_jobs(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(SavedJob, JobListing, JobSource.source_name)
        .join(JobListing, JobListing.id == SavedJob.job_id)
        .join(JobSource, JobSource.id == JobListing.source_id)
        .where(SavedJob.user_id == user.id)
        .order_by(SavedJob.updated_at.desc())
    ).all()
    job_ids = [job.id for _, job, _ in rows]
    skill_map: dict[int, list[str]] = {}
    if job_ids:
        for jid, name in db.execute(
            select(ExtractedSkill.job_id, Skill.canonical_name)
            .join(Skill, Skill.id == ExtractedSkill.skill_id)
            .where(ExtractedSkill.job_id.in_(job_ids))
        ).all():
            skill_map.setdefault(jid, []).append(name)
    return {
        "total": len(rows),
        "items": [
            {
                "id": job.id,
                "title": job.title,
                "company": job.company,
                "location": job.location,
                "role": job.role,
                "posted_at": job.posted_at,
                "source_url": job.source_url,
                "source_name": source_name,
                "is_sample": job.is_sample,
                "skills": skill_map.get(job.id, []),
                "saved_status": saved.status,
                "saved_notes": saved.notes,
                "applied_at": saved.applied_at,
            }
            for saved, job, source_name in rows
        ],
    }


@router.post("/jobs/{job_id}/save", status_code=status.HTTP_201_CREATED)
def save_job(
    job_id: int,
    payload: TrackingUpdate | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    job = db.get(JobListing, job_id)
    if job is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job listing not found")
    next_status = payload.status if payload and payload.status else "saved"
    if next_status not in APPLICATION_STATUSES:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid application status")
    existing = db.scalar(
        select(SavedJob).where(SavedJob.user_id == user.id, SavedJob.job_id == job_id)
    )
    if existing is None:
        existing = SavedJob(
            user_id=user.id,
            job_id=job_id,
            status=next_status,
            notes=payload.notes if payload else None,
            applied_at=_utcnow() if next_status == "applied" else None,
        )
        db.add(existing)
        db.add(
            SkillProgressEvent(
                user_id=user.id,
                skill_id=None,
                skill_name=job.title[:120],
                event_type="job_saved",
                detail=(job.company or "Saved job")[:280],
            )
        )
    else:
        existing.status = next_status
        if payload and payload.notes is not None:
            existing.notes = payload.notes
        if next_status == "applied" and existing.applied_at is None:
            existing.applied_at = _utcnow()
    db.commit()
    return {"job_id": job.id, "saved_status": existing.status, "saved_notes": existing.notes}


@router.patch("/jobs/{job_id}/tracking")
def update_job_tracking(
    job_id: int,
    payload: TrackingUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entry = db.scalar(select(SavedJob).where(SavedJob.user_id == user.id, SavedJob.job_id == job_id))
    if entry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Saved job not found")
    if payload.status is not None:
        if payload.status not in APPLICATION_STATUSES:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid application status")
        entry.status = payload.status
        if payload.status == "applied" and entry.applied_at is None:
            entry.applied_at = _utcnow()
    if payload.notes is not None:
        entry.notes = payload.notes
    db.commit()
    return {"job_id": job_id, "saved_status": entry.status, "saved_notes": entry.notes}


@router.delete("/jobs/{job_id}/save", status_code=status.HTTP_204_NO_CONTENT)
def unsave_job(
    job_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entry = db.scalar(select(SavedJob).where(SavedJob.user_id == user.id, SavedJob.job_id == job_id))
    if entry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Saved job not found")
    db.delete(entry)
    db.commit()


# ---------- Unified Opportunities Feed (Jobs + Internships) ----------
@router.get("/opportunities")
def list_opportunities(
    opp_type: str = Query(default="all", alias="type"),  # all | job | internship
    search: str | None = None,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=60),
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
):
    results: list[dict[str, Any]] = []
    today = date.today()
    pat = f"%{search.strip().lower()}%" if search and search.strip() else None

    if opp_type in {"all", "internship"}:
        istmt = select(Internship).where(
            Internship.status == "active",
            or_(Internship.deadline.is_(None), Internship.deadline >= today),
        )
        if pat:
            istmt = istmt.where(
                or_(
                    func.lower(Internship.title).like(pat),
                    func.lower(func.coalesce(Internship.company, "")).like(pat),
                    func.lower(func.coalesce(Internship.skills_json, "")).like(pat),
                )
            )
        for rec in db.scalars(istmt.order_by(Internship.posted_at.desc()).limit(120)).all():
            results.append(
                {
                    "id": rec.id,
                    "opportunity_type": "internship",
                    "title": rec.title,
                    "company": rec.company,
                    "location": rec.location,
                    "work_mode": rec.work_mode,
                    "category": rec.category,
                    "posted_at": rec.posted_at.isoformat() if rec.posted_at else None,
                    "deadline": rec.deadline.isoformat() if rec.deadline else None,
                    "source_url": rec.application_url,
                    "source_name": rec.source_name,
                    "is_sample": rec.is_sample,
                    "skills": _decode_skills(rec.skills_json)[:6],
                    "stipend_text": rec.stipend_text,
                }
            )

    if opp_type in {"all", "job"} and user is not None:
        jstmt = select(JobListing, JobSource.source_name).join(JobSource, JobSource.id == JobListing.source_id)
        if pat:
            jstmt = jstmt.where(
                or_(
                    func.lower(JobListing.title).like(pat),
                    func.lower(func.coalesce(JobListing.company, "")).like(pat),
                    func.lower(JobListing.description).like(pat),
                )
            )
        jrows = db.execute(jstmt.order_by(JobListing.posted_at.desc()).limit(120)).all()
        jids = [j.id for j, _ in jrows]
        smap: dict[int, list[str]] = {}
        if jids:
            for jid, sname in db.execute(
                select(ExtractedSkill.job_id, Skill.canonical_name)
                .join(Skill, Skill.id == ExtractedSkill.skill_id)
                .where(ExtractedSkill.job_id.in_(jids))
            ).all():
                smap.setdefault(jid, []).append(sname)
        for job, sname in jrows:
            results.append(
                {
                    "id": job.id,
                    "opportunity_type": "job",
                    "title": job.title,
                    "company": job.company,
                    "location": job.location,
                    "work_mode": "remote" if (job.location or "").lower().find("remote") >= 0 else "unknown",
                    "category": job.role or "Job listing",
                    "posted_at": job.posted_at.isoformat() if job.posted_at else None,
                    "deadline": None,
                    "source_url": job.source_url,
                    "source_name": sname,
                    "is_sample": job.is_sample,
                    "skills": smap.get(job.id, [])[:6],
                    "stipend_text": None,
                }
            )

    results.sort(key=lambda r: r["posted_at"] or "", reverse=True)
    total = len(results)
    start = (page - 1) * page_size
    return {"total": total, "page": page, "page_size": page_size, "items": results[start : start + page_size]}


# ---------- Admin / Scheduled Refresh ----------
@router.post("/internships/refresh")
def refresh_internships(
    x_refresh_token: str | None = Header(default=None),
    user: User | None = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    """Refresh real internships from verified public APIs (admin/analyst or CRON_SECRET)."""
    authorized_by_cron = bool(
        config.CRON_SECRET
        and x_refresh_token
        and hmac.compare_digest(x_refresh_token, config.CRON_SECRET)
    )
    authorized_by_admin = bool(user is not None and user.role in {"admin", "analyst"})
    if not authorized_by_cron and not authorized_by_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Analyst/admin role or valid refresh token required",
        )
    return internship_service.refresh_all_internships(db)
