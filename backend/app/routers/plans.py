"""Learning plan management."""
from __future__ import annotations

import json

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import CareerTarget, LearningPlan, LearningPlanItem, Skill, SkillProgressEvent, User
from ..services import roadmap as roadmap_service
from ..schemas import (
    ITEM_STATUSES, PLAN_STATUSES, PRIORITIES, PlanCreate, PlanItemIn, PlanItemUpdate, PlanOut, PlanUpdate,
    RoadmapGenerateRequest,
)

router = APIRouter(tags=["plans"])


def _decode_json(value: str | None, default):
    if not value:
        return default
    try:
        return json.loads(value)
    except (TypeError, ValueError):
        return default


def _plan_payload(plan: LearningPlan, items: list[tuple[LearningPlanItem, Skill]]) -> dict:
    entries = [
        {
            "id": item.id, "skill_id": skill.id, "skill_name": skill.canonical_name,
            "category": skill.category, "priority": item.priority, "status": item.status,
            "stage": item.stage, "roadmap_order": item.roadmap_order,
            "target_date": item.target_date, "estimated_hours": item.estimated_hours,
            "prerequisites": _decode_json(item.prerequisites, []),
            "resources": _decode_json(item.resources, []),
            "milestones": _decode_json(item.milestones, []),
            "project": item.project, "notes": item.notes,
        }
        for item, skill in items
    ]
    done = sum(1 for entry in entries if entry["status"] == "completed")
    progress = round(done / len(entries) * 100, 1) if entries else 0.0
    return {
        "id": plan.id, "title": plan.title, "role_name": plan.role_name, "target_id": plan.target_id,
        "status": plan.status, "target_date": plan.target_date, "notes": plan.notes,
        "created_at": plan.created_at, "progress_pct": progress, "items": entries,
    }


def _items(db: Session, plan_id: int) -> list[tuple[LearningPlanItem, Skill]]:
    return db.execute(
        select(LearningPlanItem, Skill).join(Skill, Skill.id == LearningPlanItem.skill_id)
        .where(LearningPlanItem.plan_id == plan_id)
        .order_by(LearningPlanItem.roadmap_order.is_(None), LearningPlanItem.roadmap_order, LearningPlanItem.id)
    ).all()


def _owned_plan(db: Session, plan_id: int, user: User) -> LearningPlan:
    plan = db.get(LearningPlan, plan_id)
    if plan is None or plan.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Learning plan not found")
    return plan


@router.get("/learning-plans", response_model=list[PlanOut])
def list_plans(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    plans = db.scalars(
        select(LearningPlan).where(LearningPlan.user_id == user.id).order_by(LearningPlan.created_at.desc())
    ).all()
    return [_plan_payload(plan, _items(db, plan.id)) for plan in plans]


@router.post("/learning-plans", response_model=PlanOut, status_code=status.HTTP_201_CREATED)
def create_plan(payload: PlanCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    target = None
    if payload.target_id is not None:
        target = db.get(CareerTarget, payload.target_id)
        if target is None or target.user_id != user.id:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Career target not found")
    plan = LearningPlan(
        user_id=user.id,
        target_id=target.id if target else None,
        title=payload.title.strip(),
        role_name=payload.role_name or (target.role_name if target else None),
        target_date=payload.target_date,
        notes=payload.notes,
    )
    db.add(plan)
    db.commit()
    db.refresh(plan)
    return _plan_payload(plan, [])


@router.post("/learning-plans/generate-roadmap", response_model=PlanOut, status_code=status.HTTP_201_CREATED)
def generate_roadmap(payload: RoadmapGenerateRequest, user: User = Depends(get_current_user),
                     db: Session = Depends(get_db)):
    target = db.get(CareerTarget, payload.target_id)
    if target is None or target.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Career target not found")
    if not target.last_analyzed_at:
        from ..analytics.career import analyse_gap
        analyse_gap(db, target, user.id)
    items = roadmap_service.generate_roadmap(db, target, user.id)
    plan = LearningPlan(
        user_id=user.id,
        target_id=target.id,
        title=(payload.title or f"{target.role_name} learning roadmap").strip(),
        role_name=target.role_name,
    )
    db.add(plan)
    db.commit()
    db.refresh(plan)
    for item in items:
        db.add(LearningPlanItem(
            plan_id=plan.id,
            skill_id=item["skill_id"],
            priority=item["priority"],
            status=item["status"],
            stage=item["stage"],
            roadmap_order=item["roadmap_order"],
            estimated_hours=item["estimated_hours"],
            prerequisites=json.dumps(item["prerequisites"]),
            resources=json.dumps(item["resources"]),
            milestones=json.dumps(item["milestones"]),
            project=item["project"],
            notes=item["notes"],
        ))
    db.commit()
    return _plan_payload(plan, _items(db, plan.id))


@router.get("/learning-plans/{plan_id}", response_model=PlanOut)
def get_plan(plan_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    plan = _owned_plan(db, plan_id, user)
    return _plan_payload(plan, _items(db, plan.id))


@router.patch("/learning-plans/{plan_id}", response_model=PlanOut)
def update_plan(plan_id: int, payload: PlanUpdate, user: User = Depends(get_current_user),
                db: Session = Depends(get_db)):
    plan = _owned_plan(db, plan_id, user)
    data = payload.model_dump(exclude_unset=True)
    if "status" in data and data["status"] not in PLAN_STATUSES:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid plan status")
    for key, value in data.items():
        setattr(plan, key, value)
    db.commit()
    db.refresh(plan)
    return _plan_payload(plan, _items(db, plan.id))


@router.delete("/learning-plans/{plan_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_plan(plan_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    plan = _owned_plan(db, plan_id, user)
    db.execute(delete(LearningPlanItem).where(LearningPlanItem.plan_id == plan.id))
    db.delete(plan)
    db.commit()


@router.post("/learning-plans/{plan_id}/items", response_model=PlanOut, status_code=status.HTTP_201_CREATED)
def add_item(plan_id: int, payload: PlanItemIn, user: User = Depends(get_current_user),
             db: Session = Depends(get_db)):
    plan = _owned_plan(db, plan_id, user)
    if payload.priority not in PRIORITIES:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid priority")
    if payload.status not in ITEM_STATUSES:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid status")
    if db.get(Skill, payload.skill_id) is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill not found")
    existing = db.scalar(select(LearningPlanItem).where(
        LearningPlanItem.plan_id == plan.id, LearningPlanItem.skill_id == payload.skill_id))
    if existing is None:
        db.add(LearningPlanItem(
            plan_id=plan.id, skill_id=payload.skill_id, priority=payload.priority,
            status=payload.status, stage=payload.stage, roadmap_order=payload.roadmap_order,
            target_date=payload.target_date, estimated_hours=payload.estimated_hours,
            prerequisites=json.dumps(payload.prerequisites) if payload.prerequisites else None,
            resources=json.dumps(payload.resources) if payload.resources else None,
            milestones=json.dumps(payload.milestones) if payload.milestones else None,
            project=payload.project, notes=payload.notes,
        ))
    else:
        existing.priority = payload.priority
        existing.status = payload.status
        existing.stage = payload.stage
        existing.roadmap_order = payload.roadmap_order
        existing.target_date = payload.target_date
        existing.estimated_hours = payload.estimated_hours
        existing.prerequisites = json.dumps(payload.prerequisites) if payload.prerequisites else existing.prerequisites
        existing.resources = json.dumps(payload.resources) if payload.resources else existing.resources
        existing.milestones = json.dumps(payload.milestones) if payload.milestones else existing.milestones
        existing.project = payload.project
        existing.notes = payload.notes
    db.commit()
    return _plan_payload(plan, _items(db, plan.id))


@router.patch("/learning-plans/{plan_id}/items/{item_id}", response_model=PlanOut)
def update_item(plan_id: int, item_id: int, payload: PlanItemUpdate,
                user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    plan = _owned_plan(db, plan_id, user)
    item = db.get(LearningPlanItem, item_id)
    if item is None or item.plan_id != plan.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan item not found")
    data = payload.model_dump(exclude_unset=True)
    if "priority" in data and data["priority"] not in PRIORITIES:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid priority")
    if "status" in data and data["status"] not in ITEM_STATUSES:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid status")
    for key in ("prerequisites", "resources", "milestones"):
        if key in data and data[key] is not None:
            data[key] = json.dumps(data[key])
    prev_status = item.status
    for key, value in data.items():
        setattr(item, key, value)
    if "status" in data and data["status"] != prev_status:
        skill = db.get(Skill, item.skill_id)
        ev_type = (
            "plan_item_completed"
            if data["status"] == "completed"
            else "plan_item_started"
            if data["status"] == "in_progress"
            else "plan_item_reopened"
        )
        db.add(
            SkillProgressEvent(
                user_id=user.id,
                skill_id=item.skill_id,
                skill_name=skill.canonical_name if skill else f"Skill #{item.skill_id}",
                event_type=ev_type,
                detail=f"{plan.title} ({prev_status} → {data['status']})"[:280],
            )
        )
    db.commit()
    return _plan_payload(plan, _items(db, plan.id))


@router.delete("/learning-plans/{plan_id}/items/{item_id}", response_model=PlanOut)
def delete_item(plan_id: int, item_id: int, user: User = Depends(get_current_user),
                db: Session = Depends(get_db)):
    plan = _owned_plan(db, plan_id, user)
    item = db.get(LearningPlanItem, item_id)
    if item is None or item.plan_id != plan.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan item not found")
    db.delete(item)
    db.commit()
    return _plan_payload(plan, _items(db, plan.id))
