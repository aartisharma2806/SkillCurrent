"""Market analytics endpoints: overview, demand, trends, emerging skills, graph."""
from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from ..analytics import engine
from ..database import get_db
from ..deps import get_current_user
from ..models import Skill, User
from .internships import internship_summary_counts

router = APIRouter(tags=["analytics"])


def _set_no_store(response: Response) -> None:
    response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
    response.headers["Pragma"] = "no-cache"


def _iso_date(value: str | None, label: str) -> str | None:
    """Reject malformed dates with 422 instead of failing inside pandas."""
    if value is None or value.strip() == "":
        return None
    try:
        date.fromisoformat(value.strip())
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid {label}. Use YYYY-MM-DD.",
        ) from None
    return value.strip()


def _filters(
    date_from: str | None = None,
    date_to: str | None = None,
    role: str | None = None,
    location: str | None = None,
    experience_level: str | None = None,
    category: str | None = None,
    source_id: int | None = None,
) -> dict:
    return {
        "date_from": _iso_date(date_from, "date_from"), "date_to": _iso_date(date_to, "date_to"),
        "role": role,
        "location": location, "experience_level": experience_level,
        "category": category, "source_id": source_id,
    }


@router.get("/public/stats")
def public_stats(response: Response, db: Session = Depends(get_db)):
    """Aggregate platform statistics for the public landing page.

    Returns the same counts as dataset_summary, plus a compact set of rows
    the landing page uses directly, so no figure is invented on the client.
    """
    _set_no_store(response)
    frames = engine.load_frames(db)
    summary = engine.dataset_summary(db, _frames=frames)
    demand = engine.demand_rows(db, limit=5, _frames=frames)
    emerging = engine.emerging_skills(db, _frames=frames)
    breakdown = engine.demand_breakdown(db, _frames=frames)
    internships = internship_summary_counts(db)
    summary["active_internships"] = internships["active_internships"]
    summary["internship_sources"] = internships["internship_sources"]
    summary["internship_last_verified_at"] = internships["last_verified_at"]
    return {
        "summary": summary,
        "internships": internships,
        "top_skills": [
            {"skill_name": row["skill_name"], "demand_percentage": row["demand_percentage"],
             "count": row["count"]}
            for row in demand["items"][:5]
        ],
        "emerging": [
            {"skill_name": row["skill_name"], "change_pp": row["change_pp"], "status": row["status"]}
            for row in emerging["items"][:3]
        ],
        "categories": breakdown["categories"][:6],
        "roles_sample": [
            {"name": row["name"], "count": row["count"]} for row in breakdown["roles"][:4]
        ],
        "limitations": engine.LIMITATIONS,
    }


@router.get("/overview")
def overview(
    response: Response,
    date_from: str | None = None, date_to: str | None = None, role: str | None = None,
    location: str | None = None, experience_level: str | None = None,
    category: str | None = None, source_id: int | None = None,
    db: Session = Depends(get_db), _: User = Depends(get_current_user),
):
    _set_no_store(response)
    filters = _filters(date_from, date_to, role, location, experience_level, category, source_id)
    summary = engine.dataset_summary(db)
    internships = internship_summary_counts(db)
    summary["active_internships"] = internships["active_internships"]
    summary["internship_sources"] = internships["internship_sources"]
    summary["internship_last_verified_at"] = internships["last_verified_at"]
    demand = engine.demand_rows(db, filters, limit=12)
    emerging = engine.emerging_skills(db)
    breakdown = engine.demand_breakdown(db, filters)
    top_series = [
        {"skill_id": row["skill_id"], "skill_name": row["skill_name"],
         "points": engine.skill_trend(db, row["skill_id"], filters)}
        for row in demand["items"][:5]
    ]
    return {
        "summary": summary,
        "filters": filters,
        "sample_size": demand["sample_size"],
        "date_range": demand["date_range"],
        "top_skills": demand["items"],
        "breakdown": breakdown,
        "top_series": top_series,
        "emerging_highlights": emerging["items"][:5],
        "limitations": engine.LIMITATIONS,
    }


@router.get("/skills/demand")
def skill_demand(
    date_from: str | None = None, date_to: str | None = None, role: str | None = None,
    location: str | None = None, experience_level: str | None = None,
    category: str | None = None, source_id: int | None = None,
    limit: int = Query(default=50, le=500),
    db: Session = Depends(get_db), _: User = Depends(get_current_user),
):
    filters = _filters(date_from, date_to, role, location, experience_level, category, source_id)
    result = engine.demand_rows(db, filters, limit=limit)
    breakdown = engine.demand_breakdown(db, filters)
    return {
        **result,
        "categories": breakdown["categories"],
        "roles": breakdown["roles"],
        "locations": breakdown["locations"],
        "experience_levels": breakdown["experience_levels"],
        "monthly": breakdown["monthly"],
        "limitations": engine.LIMITATIONS,
    }


@router.get("/skills/trends")
def skill_trends(
    skill_ids: str | None = None,
    date_from: str | None = None, date_to: str | None = None, role: str | None = None,
    location: str | None = None, experience_level: str | None = None,
    category: str | None = None, source_id: int | None = None,
    db: Session = Depends(get_db), _: User = Depends(get_current_user),
):
    filters = _filters(date_from, date_to, role, location, experience_level, category, source_id)
    ids: list[int] = []
    if skill_ids:
        ids = [int(part) for part in skill_ids.split(",") if part.strip().isdigit()][:8]
    if not ids:
        top = engine.demand_rows(db, filters, limit=3)["items"]
        ids = [row["skill_id"] for row in top]
    series = []
    for skill_id in ids:
        skill = db.get(Skill, skill_id)
        series.append({
            "skill_id": skill_id,
            "skill_name": skill.canonical_name if skill else str(skill_id),
            "points": engine.skill_trend(db, skill_id, filters),
        })
    return {"series": series, "limitations": engine.LIMITATIONS}


@router.get("/skills/emerging")
def emerging(
    recent_days: int = Query(default=90, ge=30, le=365),
    min_sample: int = Query(default=10, ge=1, le=1000),
    db: Session = Depends(get_db), _: User = Depends(get_current_user),
):
    result = engine.emerging_skills(db, recent_days=recent_days, min_sample=min_sample)
    return {**result, "limitations": engine.LIMITATIONS}


@router.get("/skills/graph")
def skill_graph(
    role: str | None = None, category: str | None = None,
    min_strength: float = Query(default=0.05, ge=0.0, le=1.0),
    limit_nodes: int = Query(default=35, ge=5, le=120),
    db: Session = Depends(get_db), _: User = Depends(get_current_user),
):
    return engine.graph_view(db, role=role, category=category, min_strength=min_strength, limit_nodes=limit_nodes)


@router.get("/skills/graph/metrics")
def skill_graph_metrics(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return engine.graph_metrics(db)


@router.get("/analytics/quality")
def quality(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    return engine.quality_report(db)
