"""Skill catalogue endpoints."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..analytics.engine import related_skills
from ..database import get_db
from ..deps import get_current_user
from ..models import ExtractedSkill, Skill, SkillAlias, User
from ..nlp.extractor import extract_skills, extractor_engine_name, normalise_phrase
from ..schemas import RelatedSkill, SkillOut

router = APIRouter(tags=["skills"])


@router.get("/skills", response_model=dict)
def list_skills(
    search: str | None = None,
    category: str | None = None,
    limit: int = Query(default=200, le=500),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    stmt = select(Skill)
    if category:
        stmt = stmt.where(Skill.category == category)
    if search:
        pattern = f"%{search.lower()}%"
        alias_ids = select(SkillAlias.skill_id).where(SkillAlias.alias.like(pattern))
        stmt = stmt.where(or_(func.lower(Skill.canonical_name).like(pattern), Skill.id.in_(alias_ids)))
    skills = db.scalars(stmt.order_by(Skill.canonical_name).limit(limit)).all()
    counts = dict(
        db.execute(
            select(ExtractedSkill.skill_id, func.count(func.distinct(ExtractedSkill.job_id)))
            .group_by(ExtractedSkill.skill_id)
        ).all()
    )
    categories = [c for (c,) in db.execute(select(Skill.category).distinct().order_by(Skill.category)).all()]
    return {
        "total": len(skills),
        "categories": categories,
        "engine": extractor_engine_name(),
        "items": [
            {
                **SkillOut(
                    id=s.id, canonical_name=s.canonical_name, category=s.category, difficulty=s.difficulty,
                    aliases=[a.alias for a in s.aliases],
                ).model_dump(),
                "listing_count": int(counts.get(s.id, 0)),
            }
            for s in skills
        ],
    }


@router.get("/skills/categories")
def list_categories(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    rows = db.execute(select(Skill.category, func.count(Skill.id)).group_by(Skill.category)).all()
    return [{"name": name, "count": count} for name, count in rows]


@router.post("/skills/extract")
def extract_from_text(payload: dict, _: User = Depends(get_current_user)):
    """Run the NLP pipeline on any text (used by the extraction preview)."""
    text = (payload or {}).get("text", "")
    if not isinstance(text, str) or len(text) < 5:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Provide a longer text")
    results = extract_skills(text[:20000])
    return {
        "engine": extractor_engine_name(),
        "count": len(results),
        "skills": [
            {"skill_name": r.skill_name, "original_phrase": r.original_phrase,
             "confidence": round(r.confidence, 3), "method": r.method}
            for r in results
        ],
    }


@router.post("/skills/normalize")
def normalize_name(payload: dict, _: User = Depends(get_current_user)):
    phrase = str((payload or {}).get("phrase", "")).strip()
    if not phrase:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Provide a phrase")
    canonical = normalise_phrase(phrase)
    return {"input": phrase, "canonical_name": canonical, "found": canonical is not None}


@router.get("/skills/{skill_id}", response_model=dict)
def skill_detail(skill_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    skill = db.get(Skill, skill_id)
    if skill is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill not found")
    listings = db.scalar(
        select(func.count(func.distinct(ExtractedSkill.job_id))).where(ExtractedSkill.skill_id == skill_id)
    )
    return {
        "id": skill.id,
        "canonical_name": skill.canonical_name,
        "category": skill.category,
        "difficulty": skill.difficulty,
        "aliases": [a.alias for a in skill.aliases],
        "listing_count": int(listings or 0),
    }


@router.get("/skills/{skill_id}/relationships", response_model=list[RelatedSkill])
def skill_relationships(skill_id: int, limit: int = Query(default=8, le=25),
                        db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    if db.get(Skill, skill_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill not found")
    return related_skills(db, skill_id, limit=limit)
