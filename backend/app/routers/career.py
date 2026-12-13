"""Career targets, gap analysis and learning priorities."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..analytics import engine
from ..analytics.career import METHODOLOGY, analyse_gap, role_requirements
from ..database import get_db
from ..deps import get_current_user
from ..models import CareerGapResult, CareerTarget, LearningPlan, Skill, User
from ..schemas import CareerTargetIn, CareerTargetOut, GapAnalysisOut
from ..services import ingest as ingest_service

router = APIRouter(tags=["career"])


@router.get("/career-targets", response_model=list[CareerTargetOut])
def list_targets(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    targets = db.scalars(
        select(CareerTarget).where(CareerTarget.user_id == user.id).order_by(CareerTarget.created_at.desc())
    ).all()
    return [CareerTargetOut.model_validate(t) for t in targets]


@router.post("/career-targets", response_model=CareerTargetOut, status_code=status.HTTP_201_CREATED)
def create_target(payload: CareerTargetIn, user: User = Depends(get_current_user),
                  db: Session = Depends(get_db)):
    available = set(ingest_service.list_roles_with_data(db))
    if payload.role_name not in available:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Role '{payload.role_name}' has no listings in the dataset",
        )
    existing = db.scalar(select(CareerTarget).where(
        CareerTarget.user_id == user.id, CareerTarget.role_name == payload.role_name))
    if existing is not None:
        return CareerTargetOut.model_validate(existing)
    target = CareerTarget(user_id=user.id, role_name=payload.role_name, notes=payload.notes)
    db.add(target)
    db.commit()
    db.refresh(target)
    return CareerTargetOut.model_validate(target)


@router.delete("/career-targets/{target_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_target(target_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    target = db.get(CareerTarget, target_id)
    if target is None or target.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Career target not found")
    plan_ids = db.scalars(select(LearningPlan.id).where(LearningPlan.target_id == target.id)).all()
    if plan_ids:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT,
                            detail="Remove the learning plans linked to this target first")
    db.execute(delete(CareerGapResult).where(CareerGapResult.target_id == target.id))
    db.delete(target)
    db.commit()


@router.post("/career-targets/{target_id}/analyze", response_model=GapAnalysisOut)
def analyze(target_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    target = db.get(CareerTarget, target_id)
    if target is None or target.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Career target not found")
    return analyse_gap(db, target, user.id)


@router.get("/career-targets/{target_id}/priorities", response_model=dict)
def priorities(target_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    target = db.get(CareerTarget, target_id)
    if target is None or target.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Career target not found")
    result = analyse_gap(db, target, user.id)
    return {
        "target_id": target.id,
        "role_name": target.role_name,
        "coverage_score": result["coverage_score"],
        "high": result["priorities"]["high"],
        "medium": result["priorities"]["medium"],
        "low": result["priorities"]["low"],
        "methodology": METHODOLOGY,
        "limitations": result["limitations"],
    }


@router.get("/career-targets/{target_id}/gap")
def latest_gap(target_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Return the stored gap result without recomputing it."""
    target = db.get(CareerTarget, target_id)
    if target is None or target.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Career target not found")
    rows = db.execute(
        select(CareerGapResult, Skill).join(Skill, Skill.id == CareerGapResult.skill_id)
        .where(CareerGapResult.target_id == target.id).order_by(CareerGapResult.priority_score.desc())
    ).all()
    return {
        "target_id": target.id,
        "role_name": target.role_name,
        "coverage_score": target.last_coverage,
        "last_analyzed_at": target.last_analyzed_at,
        "items": [
            {"skill_id": skill.id, "skill_name": skill.canonical_name, "category": skill.category,
             "gap_level": gap.gap_level, "priority": gap.priority,
             "requirement_frequency": gap.requirement_frequency,
             "priority_score": gap.priority_score, "explanation": gap.explanation}
            for gap, skill in rows
        ],
    }


@router.get("/roles/{role_name}/requirements")
def role_requirements_endpoint(role_name: str, db: Session = Depends(get_db),
                               _: User = Depends(get_current_user)):
    requirements, sample = role_requirements(db, role_name)
    if sample == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No listings for that role")
    return {"role_name": role_name, "role_sample_size": sample, "requirements": requirements,
            "methodology": METHODOLOGY, "limitations": engine.LIMITATIONS}
