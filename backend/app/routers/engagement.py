"""Student engagement, weekly learning goals, progress history, and grounded recommendations."""
from __future__ import annotations

import json
from datetime import date, datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import (
    CareerGapResult,
    CareerTarget,
    ExtractedSkill,
    Internship,
    JobListing,
    JobSource,
    LearningPlan,
    LearningPlanItem,
    SavedInternship,
    SavedJob,
    Skill,
    SkillProgressEvent,
    User,
    UserSkill,
    WeeklyGoal,
)
from ..schemas import WeeklyGoalIn

router = APIRouter(tags=["engagement"])


def _week_start(today: date | None = None) -> date:
    d = today or date.today()
    return d - timedelta(days=d.weekday())


def _decode_skills(raw: str | None) -> list[str]:
    if not raw:
        return []
    try:
        arr = json.loads(raw)
        return [str(x) for x in arr if isinstance(x, str)]
    except (TypeError, ValueError):
        return []


@router.get("/engagement/summary")
def engagement_summary(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Return personalized, strictly database-grounded student progress & recommendations."""
    today = date.today()
    wk_start = _week_start(today)
    wk_start_dt = datetime.combine(wk_start, datetime.min.time(), tzinfo=timezone.utc)

    # 1. Skills profile summary
    user_skill_rows = db.execute(
        select(UserSkill, Skill)
        .join(Skill, Skill.id == UserSkill.skill_id)
        .where(UserSkill.user_id == user.id)
    ).all()
    user_skill_names = {skill.canonical_name for _, skill in user_skill_rows}
    by_level = {"expert": 0, "advanced": 0, "intermediate": 0, "beginner": 0}
    for us, _ in user_skill_rows:
        lvl = (us.proficiency or "beginner").lower()
        by_level[lvl] = by_level.get(lvl, 0) + 1
    skills_learned = by_level["advanced"] + by_level["expert"]
    skills_learning = by_level["beginner"] + by_level["intermediate"]

    # 2. Plans & roadmap progress
    plans = db.scalars(
        select(LearningPlan).where(LearningPlan.user_id == user.id).order_by(LearningPlan.created_at.desc())
    ).all()
    active_plans = [p for p in plans if p.status == "active"]
    plan_ids = [p.id for p in active_plans]
    item_counts = {"todo": 0, "in_progress": 0, "completed": 0}
    if plan_ids:
        for st, cnt in db.execute(
            select(LearningPlanItem.status, func.count())
            .where(LearningPlanItem.plan_id.in_(plan_ids))
            .group_by(LearningPlanItem.status)
        ).all():
            item_counts[st] = int(cnt or 0)
    total_plan_items = sum(item_counts.values())
    progress_pct = round(item_counts["completed"] / total_plan_items * 100, 1) if total_plan_items else 0.0

    # 3. Career readiness & remaining priority gaps
    target = db.scalar(
        select(CareerTarget)
        .where(CareerTarget.user_id == user.id)
        .order_by(CareerTarget.created_at.desc())
    )
    remaining_priority_skills: list[dict[str, Any]] = []
    if target is not None:
        gap_rows = db.execute(
            select(CareerGapResult, Skill)
            .join(Skill, Skill.id == CareerGapResult.skill_id)
            .where(
                CareerGapResult.target_id == target.id,
                CareerGapResult.gap_level.in_(["missing", "insufficient"]),
            )
            .order_by(CareerGapResult.priority_score.desc())
            .limit(5)
        ).all()
        remaining_priority_skills = [
            {
                "skill_id": skill.id,
                "skill_name": skill.canonical_name,
                "priority": gap.priority or "medium",
                "gap_level": gap.gap_level,
                "explanation": gap.explanation,
            }
            for gap, skill in gap_rows
        ]

    # 4. Weekly goal & real completed actions this week
    goal = db.scalar(
        select(WeeklyGoal).where(WeeklyGoal.user_id == user.id, WeeklyGoal.week_start == wk_start)
    )
    positive_events = (
        "skill_added",
        "skill_updated",
        "plan_item_started",
        "plan_item_completed",
        "internship_saved",
        "internship_applied",
        "job_saved",
    )
    completed_this_week = int(
        db.scalar(
            select(func.count())
            .select_from(SkillProgressEvent)
            .where(
                SkillProgressEvent.user_id == user.id,
                SkillProgressEvent.created_at >= wk_start_dt,
                SkillProgressEvent.event_type.in_(positive_events),
            )
        )
        or 0
    )

    # 5. Progress history (recent real events)
    history_rows = db.scalars(
        select(SkillProgressEvent)
        .where(SkillProgressEvent.user_id == user.id)
        .order_by(SkillProgressEvent.created_at.desc())
        .limit(10)
    ).all()
    progress_history = [
        {
            "id": ev.id,
            "skill_name": ev.skill_name,
            "event_type": ev.event_type,
            "detail": ev.detail,
            "created_at": ev.created_at.isoformat() if ev.created_at else None,
        }
        for ev in history_rows
    ]

    # 6. Saved internships, jobs, and upcoming deadlines
    saved_intern_rows = db.execute(
        select(SavedInternship, Internship)
        .join(Internship, Internship.id == SavedInternship.internship_id)
        .where(SavedInternship.user_id == user.id)
        .order_by(SavedInternship.updated_at.desc())
    ).all()
    saved_intern_map = {rec.id: saved.status for saved, rec in saved_intern_rows}
    saved_status_counts: dict[str, int] = {}
    upcoming_deadlines: list[dict[str, Any]] = []
    for saved, rec in saved_intern_rows:
        saved_status_counts[saved.status] = saved_status_counts.get(saved.status, 0) + 1
        if rec.deadline and rec.deadline >= today and rec.status == "active" and saved.status not in {"rejected", "accepted"}:
            days_left = (rec.deadline - today).days
            upcoming_deadlines.append(
                {
                    "id": rec.id,
                    "title": rec.title,
                    "company": rec.company,
                    "deadline": rec.deadline.isoformat(),
                    "days_left": days_left,
                    "saved_status": saved.status,
                    "application_url": rec.application_url,
                }
            )
    upcoming_deadlines.sort(key=lambda x: x["deadline"])
    saved_jobs_count = int(
        db.scalar(select(func.count()).select_from(SavedJob).where(SavedJob.user_id == user.id)) or 0
    )

    # 7. Grounded matching internships (real active internships only)
    active_internships = db.scalars(
        select(Internship)
        .where(
            Internship.status == "active",
            or_(Internship.deadline.is_(None), Internship.deadline >= today),
        )
        .order_by(Internship.first_discovered_at.desc())
        .limit(150)
    ).all()
    preferred_role = (user.preferred_role or (target.role_name if target else "") or "").strip()
    pr_tokens = [tok for tok in preferred_role.lower().split() if len(tok) > 3]
    preferred_loc = (user.preferred_location or "").strip().lower()

    scored_internships: list[tuple[tuple[int, int, int, int], dict[str, Any]]] = []
    for rec in active_internships:
        skills = _decode_skills(rec.skills_json)
        matched = [s for s in skills if s in user_skill_names]
        role_hit = 1 if pr_tokens and any(tok in f"{rec.title} {rec.category}".lower() for tok in pr_tokens) else 0
        loc_hit = 1 if preferred_loc and preferred_loc in (rec.location or "").lower() else 0
        if not matched and not role_hit and not loc_hit and user_skill_names:
            continue
        reasons: list[str] = []
        if matched:
            reasons.append(f"Matches {len(matched)} of your skills ({', '.join(matched[:3])})")
        if role_hit:
            reasons.append(f"Aligns with {preferred_role}")
        if loc_hit:
            reasons.append(f"Near {user.preferred_location}")
        if not reasons:
            reasons.append(f"Recently listed {rec.category} internship")
        score = (len(matched), role_hit, loc_hit, rec.posted_at.toordinal() if rec.posted_at else 0)
        scored_internships.append(
            (
                score,
                {
                    "id": rec.id,
                    "title": rec.title,
                    "company": rec.company,
                    "category": rec.category,
                    "location": rec.location,
                    "work_mode": rec.work_mode,
                    "deadline": rec.deadline.isoformat() if rec.deadline else None,
                    "application_url": rec.application_url,
                    "source_name": rec.source_name,
                    "matched_skills": matched[:5],
                    "match_reason": " · ".join(reasons),
                    "saved_status": saved_intern_map.get(rec.id),
                },
            )
        )
    scored_internships.sort(key=lambda item: item[0], reverse=True)
    matching_internships = [item[1] for item in scored_internships[:4]]

    newly_discovered = [
        {
            "id": rec.id,
            "title": rec.title,
            "company": rec.company,
            "category": rec.category,
            "location": rec.location,
            "work_mode": rec.work_mode,
            "deadline": rec.deadline.isoformat() if rec.deadline else None,
            "first_discovered_at": rec.first_discovered_at.isoformat() if rec.first_discovered_at else None,
            "saved_status": saved_intern_map.get(rec.id),
        }
        for rec in sorted(
            active_internships,
            key=lambda r: r.first_discovered_at or datetime.min.replace(tzinfo=timezone.utc),
            reverse=True,
        )[:4]
    ]

    # 8. Grounded matching jobs
    recent_jobs = db.execute(
        select(JobListing, JobSource.source_name)
        .join(JobSource, JobSource.id == JobListing.source_id)
        .order_by(JobListing.is_sample.asc(), JobListing.posted_at.desc())
        .limit(120)
    ).all()
    job_ids = [j.id for j, _ in recent_jobs]
    job_skills: dict[int, list[str]] = {}
    if job_ids:
        for jid, sname in db.execute(
            select(ExtractedSkill.job_id, Skill.canonical_name)
            .join(Skill, Skill.id == ExtractedSkill.skill_id)
            .where(ExtractedSkill.job_id.in_(job_ids))
        ).all():
            job_skills.setdefault(jid, []).append(sname)

    scored_jobs: list[tuple[tuple[int, int, int], dict[str, Any]]] = []
    for job, sname in recent_jobs:
        skills = job_skills.get(job.id, [])
        matched = [s for s in skills if s in user_skill_names]
        role_hit = 1 if pr_tokens and any(tok in f"{job.title} {job.role or ''}".lower() for tok in pr_tokens) else 0
        if not matched and not role_hit:
            continue
        reasons = []
        if matched:
            reasons.append(f"Matches {len(matched)} skill{'s' if len(matched) != 1 else ''} ({', '.join(matched[:3])})")
        if role_hit:
            reasons.append(f"Matches target role {preferred_role}")
        scored_jobs.append(
            (
                (len(matched), role_hit, 0 if job.is_sample else 1),
                {
                    "id": job.id,
                    "title": job.title,
                    "company": job.company,
                    "location": job.location,
                    "role": job.role,
                    "is_sample": job.is_sample,
                    "source_name": sname,
                    "source_url": job.source_url,
                    "matched_skills": matched[:5],
                    "total_skills": len(skills),
                    "match_reason": " · ".join(reasons),
                },
            )
        )
    scored_jobs.sort(key=lambda item: item[0], reverse=True)
    matching_jobs = [item[1] for item in scored_jobs[:4]]

    # 9. Honest in-app reminders
    reminders: list[dict[str, str]] = []
    soon = [d for d in upcoming_deadlines if d["days_left"] <= 14]
    if soon:
        first = soon[0]
        reminders.append(
            {
                "kind": "deadline",
                "title": f"Deadline in {first['days_left']} day{'s' if first['days_left'] != 1 else ''}",
                "body": f"{first['title']} ({first['company'] or 'Internship'}) closes {first['deadline']}.",
                "to": "/saved",
            }
        )
    target_actions = goal.target_actions if goal else 3
    if completed_this_week < target_actions:
        remaining = target_actions - completed_this_week
        reminders.append(
            {
                "kind": "goal",
                "title": f"{remaining} action{'s' if remaining != 1 else ''} left this week",
                "body": f"Weekly goal: {completed_this_week} of {target_actions} completed since {wk_start.isoformat()}.",
                "to": "/planner",
            }
        )
    if not user_skill_rows:
        reminders.append(
            {
                "kind": "profile",
                "title": "Add your skills to unlock matching",
                "body": "SkillCurrent matches jobs and internships strictly from your saved skill list.",
                "to": "/settings",
            }
        )
    elif target is None:
        reminders.append(
            {
                "kind": "career",
                "title": "Choose a target role",
                "body": "Compare your skills against real requirements to rank your top learning priorities.",
                "to": "/career",
            }
        )
    elif item_counts["in_progress"] > 0:
        reminders.append(
            {
                "kind": "roadmap",
                "title": f"{item_counts['in_progress']} roadmap skill{'s' if item_counts['in_progress'] != 1 else ''} in progress",
                "body": "Mark completed steps in your roadmap to log progress history.",
                "to": "/planner",
            }
        )

    return {
        "skills_summary": {
            "total": len(user_skill_rows),
            "learned": skills_learned,
            "learning": skills_learning,
            "by_level": by_level,
        },
        "readiness": {
            "target_role": target.role_name if target else None,
            "coverage_score": target.last_coverage if target else None,
            "last_analyzed_at": target.last_analyzed_at.isoformat() if target and target.last_analyzed_at else None,
            "remaining_priority_skills": remaining_priority_skills,
        },
        "roadmap_progress": {
            "active_plans": len(active_plans),
            "todo": item_counts["todo"],
            "in_progress": item_counts["in_progress"],
            "completed": item_counts["completed"],
            "total_items": total_plan_items,
            "progress_pct": progress_pct,
        },
        "weekly_goal": {
            "week_start": wk_start.isoformat(),
            "target_actions": target_actions,
            "completed_this_week": completed_this_week,
            "focus_note": goal.focus_note if goal else None,
        },
        "progress_history": progress_history,
        "matching_jobs": matching_jobs,
        "matching_internships": matching_internships,
        "newly_discovered_internships": newly_discovered,
        "saved_summary": {
            "saved_internships": len(saved_intern_rows),
            "saved_jobs": saved_jobs_count,
            "applied_count": saved_status_counts.get("applied", 0) + saved_status_counts.get("interviewing", 0),
            "by_status": saved_status_counts,
            "upcoming_deadlines": upcoming_deadlines[:5],
        },
        "reminders": reminders[:4],
    }


@router.put("/engagement/weekly-goal")
def upsert_weekly_goal(
    payload: WeeklyGoalIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    wk_start = _week_start()
    goal = db.scalar(
        select(WeeklyGoal).where(WeeklyGoal.user_id == user.id, WeeklyGoal.week_start == wk_start)
    )
    if goal is None:
        goal = WeeklyGoal(
            user_id=user.id,
            week_start=wk_start,
            target_actions=payload.target_actions,
            focus_note=(payload.focus_note.strip() if payload.focus_note else None),
        )
        db.add(goal)
    else:
        goal.target_actions = payload.target_actions
        goal.focus_note = payload.focus_note.strip() if payload.focus_note else None
    db.commit()
    db.refresh(goal)
    return {
        "week_start": goal.week_start.isoformat(),
        "target_actions": goal.target_actions,
        "focus_note": goal.focus_note,
    }
