"""Idempotent, transactional, PII-free migration script for SkillCurrent student accounts.

Copies student accounts (including approved demo_student when requested) and their related
skills, career targets, career gap results, learning plans, and learning plan items from
a source PostgreSQL/SQLite DB into a target PostgreSQL DB.

Strict safety guarantees:
- NEVER migrates admin accounts (role == 'admin' or email == ADMIN_EMAIL).
- NEVER copies refresh_tokens (students authenticate fresh on production).
- NEVER overwrites existing production users (matches strictly by normalized email).
- Preserves portable scrypt$ password hashes, email_verified, profile fields, and timestamps.
- Remaps all foreign keys safely using production Skill.canonical_name and new IDs.
- Supports --dry-run (strictly read-only, zero DDL, zero writes).
- Never prints emails, names, passwords, password hashes, or connection URLs.

Usage (PowerShell):
  $env:TARGET_DATABASE_URL = '<Supabase Session Pooler URI>'
  .venv/Scripts/python.exe backend/scripts/migrate_students.py --dry-run
  .venv/Scripts/python.exe backend/scripts/migrate_students.py
  Remove-Item Env:TARGET_DATABASE_URL
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Any

from sqlalchemy import create_engine, event, select, text
from sqlalchemy.orm import Session, sessionmaker

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import config  # noqa: E402
from app.database import build_engine_kwargs, parse_database_url, safe_db_error_summary  # noqa: E402
from app.models import (  # noqa: E402
    CareerGapResult,
    CareerTarget,
    LearningPlan,
    LearningPlanItem,
    Skill,
    User,
    UserSkill,
)


def _read_db_url(env_name: str, *, allow_backend_dotenv: bool = False) -> str:
    val = os.getenv(env_name, "").strip()
    if val:
        return val
    if allow_backend_dotenv:
        dotenv_path = BACKEND_DIR / ".env"
        if dotenv_path.is_file():
            for line in dotenv_path.read_text(encoding="utf-8").splitlines():
                stripped = line.strip()
                if not stripped or stripped.startswith("#") or "=" not in stripped:
                    continue
                k, v = stripped.split("=", 1)
                if k.strip() == "DATABASE_URL":
                    return v.strip()
    raise SystemExit(f"Missing {env_name}. Set it in the environment (do not commit credentials).")


def _make_session(raw_url: str):
    target, meta = parse_database_url(raw_url)
    kwargs = build_engine_kwargs(meta, serverless=False)
    engine = create_engine(target, **kwargs)
    if meta.get("connection_mode") != "sqlite":
        @event.listens_for(engine, "connect")
        def _set_search_path(dbapi_connection, _connection_record) -> None:
            with dbapi_connection.cursor() as cursor:
                cursor.execute("SET search_path TO public")
            dbapi_connection.commit()
    return engine, meta, sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def migrate_students(
    src_db: Session,
    dst_db: Session,
    *,
    dry_run: bool = False,
    include_demo: bool = True,
) -> dict[str, Any]:
    admin_email = config.ADMIN_EMAIL.strip().lower()
    demo_email = config.DEMO_EMAIL.strip().lower()

    src_users = src_db.scalars(select(User).order_by(User.id)).all()
    eligible: list[User] = []
    excluded_admin = 0
    excluded_demo = 0
    for u in src_users:
        email = u.email.strip().lower()
        if u.role == "admin" or email == admin_email:
            excluded_admin += 1
            continue
        if not include_demo and email == demo_email:
            excluded_demo += 1
            continue
        eligible.append(u)

    src_skills_by_id = {s.id: s.canonical_name for s in src_db.scalars(select(Skill)).all()}
    dst_skills_by_name = {s.canonical_name: s.id for s in dst_db.scalars(select(Skill)).all()}

    missing_skills: set[str] = set()
    existing_dst_users = {u.email.strip().lower(): u for u in dst_db.scalars(select(User)).all()}

    stats: dict[str, int] = {
        "eligible_students": len(eligible),
        "excluded_admin": excluded_admin,
        "excluded_demo": excluded_demo,
        "users_inserted": 0,
        "users_skipped_existing": 0,
        "user_skills_inserted": 0,
        "user_skills_skipped": 0,
        "career_targets_inserted": 0,
        "career_targets_skipped": 0,
        "career_gap_results_inserted": 0,
        "career_gap_results_skipped": 0,
        "learning_plans_inserted": 0,
        "learning_plans_skipped": 0,
        "learning_plan_items_inserted": 0,
        "learning_plan_items_skipped": 0,
        "refresh_tokens_copied": 0,
    }

    for src_user in eligible:
        norm_email = src_user.email.strip().lower()
        if not (src_user.password_hash or "").startswith("scrypt$"):
            raise RuntimeError(f"Unsupported password hash scheme on eligible local_id={src_user.id}.")

        src_uskills = src_db.scalars(select(UserSkill).where(UserSkill.user_id == src_user.id)).all()
        src_targets = src_db.scalars(
            select(CareerTarget).where(CareerTarget.user_id == src_user.id).order_by(CareerTarget.id)
        ).all()
        src_plans = src_db.scalars(
            select(LearningPlan).where(LearningPlan.user_id == src_user.id).order_by(LearningPlan.id)
        ).all()

        # Validate every referenced skill exists in production BEFORE writing anything.
        target_ids = [t.id for t in src_targets]
        src_gaps = (
            src_db.scalars(select(CareerGapResult).where(CareerGapResult.target_id.in_(target_ids))).all()
            if target_ids else []
        )
        plan_ids = [p.id for p in src_plans]
        src_plan_items = (
            src_db.scalars(select(LearningPlanItem).where(LearningPlanItem.plan_id.in_(plan_ids))).all()
            if plan_ids else []
        )
        for row in (*src_uskills, *src_gaps, *src_plan_items):
            cname = src_skills_by_id.get(row.skill_id)
            if not cname or cname not in dst_skills_by_name:
                missing_skills.add(cname or f"skill_id={row.skill_id}")

        existing_dst = existing_dst_users.get(norm_email)
        if existing_dst is not None:
            # Never overwrite existing production user profiles, passwords, or roles.
            stats["users_skipped_existing"] += 1
            if existing_dst.role != "student":
                continue
            dst_user_id = existing_dst.id
        else:
            stats["users_inserted"] += 1
            if dry_run:
                dst_user_id = None
            else:
                new_user = User(
                    name=src_user.name,
                    email=norm_email,
                    password_hash=src_user.password_hash,
                    token_version=int(src_user.token_version or 0),
                    email_verified=bool(src_user.email_verified),
                    role="student",
                    experience_level=src_user.experience_level or "entry",
                    education=src_user.education,
                    preferred_role=src_user.preferred_role,
                    preferred_location=src_user.preferred_location,
                    career_goals=src_user.career_goals,
                    created_at=src_user.created_at,
                    updated_at=src_user.updated_at,
                )
                dst_db.add(new_user)
                dst_db.flush()
                dst_user_id = new_user.id
                existing_dst_users[norm_email] = new_user

        if dry_run:
            if existing_dst is None:
                stats["user_skills_inserted"] += len(src_uskills)
                stats["career_targets_inserted"] += len(src_targets)
                stats["career_gap_results_inserted"] += len(src_gaps)
                stats["learning_plans_inserted"] += len(src_plans)
                stats["learning_plan_items_inserted"] += len(src_plan_items)
            continue

        # 1. User skills
        dst_us_existing = set(
            dst_db.scalars(select(UserSkill.skill_id).where(UserSkill.user_id == dst_user_id)).all()
        )
        for us in src_uskills:
            dst_skill_id = dst_skills_by_name[src_skills_by_id[us.skill_id]]
            if dst_skill_id in dst_us_existing:
                stats["user_skills_skipped"] += 1
                continue
            dst_db.add(
                UserSkill(
                    user_id=dst_user_id,
                    skill_id=dst_skill_id,
                    proficiency=us.proficiency,
                    created_at=us.created_at,
                    updated_at=us.updated_at,
                )
            )
            dst_us_existing.add(dst_skill_id)
            stats["user_skills_inserted"] += 1

        # 2. Career targets
        dst_targets_map = {
            t.role_name: t.id
            for t in dst_db.scalars(select(CareerTarget).where(CareerTarget.user_id == dst_user_id)).all()
        }
        src_to_dst_target: dict[int, int] = {}
        for tgt in src_targets:
            if tgt.role_name in dst_targets_map:
                src_to_dst_target[tgt.id] = dst_targets_map[tgt.role_name]
                stats["career_targets_skipped"] += 1
                continue
            new_tgt = CareerTarget(
                user_id=dst_user_id,
                role_name=tgt.role_name,
                notes=tgt.notes,
                last_coverage=tgt.last_coverage,
                last_analyzed_at=tgt.last_analyzed_at,
                created_at=tgt.created_at,
                updated_at=tgt.updated_at,
            )
            dst_db.add(new_tgt)
            dst_db.flush()
            dst_targets_map[tgt.role_name] = new_tgt.id
            src_to_dst_target[tgt.id] = new_tgt.id
            stats["career_targets_inserted"] += 1

        # 3. Career gap results
        for gap in src_gaps:
            dst_tid = src_to_dst_target[gap.target_id]
            dst_skill_id = dst_skills_by_name[src_skills_by_id[gap.skill_id]]
            exists = dst_db.scalar(
                select(CareerGapResult.id).where(
                    CareerGapResult.target_id == dst_tid,
                    CareerGapResult.skill_id == dst_skill_id,
                )
            )
            if exists is not None:
                stats["career_gap_results_skipped"] += 1
                continue
            dst_db.add(
                CareerGapResult(
                    target_id=dst_tid,
                    skill_id=dst_skill_id,
                    gap_level=gap.gap_level,
                    priority=gap.priority,
                    requirement_frequency=gap.requirement_frequency,
                    priority_score=gap.priority_score,
                    explanation=gap.explanation,
                    created_at=gap.created_at,
                )
            )
            stats["career_gap_results_inserted"] += 1

        # 4. Learning plans + items
        dst_plans_by_key = {
            (p.title, p.role_name): p.id
            for p in dst_db.scalars(select(LearningPlan).where(LearningPlan.user_id == dst_user_id)).all()
        }
        src_to_dst_plan: dict[int, int] = {}
        for plan in src_plans:
            pkey = (plan.title, plan.role_name)
            if pkey in dst_plans_by_key:
                src_to_dst_plan[plan.id] = dst_plans_by_key[pkey]
                stats["learning_plans_skipped"] += 1
                continue
            new_plan = LearningPlan(
                user_id=dst_user_id,
                target_id=src_to_dst_target.get(plan.target_id) if plan.target_id is not None else None,
                title=plan.title,
                role_name=plan.role_name,
                status=plan.status,
                target_date=plan.target_date,
                notes=plan.notes,
                created_at=plan.created_at,
                updated_at=plan.updated_at,
            )
            dst_db.add(new_plan)
            dst_db.flush()
            dst_plans_by_key[pkey] = new_plan.id
            src_to_dst_plan[plan.id] = new_plan.id
            stats["learning_plans_inserted"] += 1

        for item in src_plan_items:
            dst_pid = src_to_dst_plan[item.plan_id]
            dst_skill_id = dst_skills_by_name[src_skills_by_id[item.skill_id]]
            exists = dst_db.scalar(
                select(LearningPlanItem.id).where(
                    LearningPlanItem.plan_id == dst_pid,
                    LearningPlanItem.skill_id == dst_skill_id,
                )
            )
            if exists is not None:
                stats["learning_plan_items_skipped"] += 1
                continue
            dst_db.add(
                LearningPlanItem(
                    plan_id=dst_pid,
                    skill_id=dst_skill_id,
                    priority=item.priority,
                    status=item.status,
                    stage=item.stage,
                    roadmap_order=item.roadmap_order,
                    target_date=item.target_date,
                    estimated_hours=item.estimated_hours,
                    prerequisites=item.prerequisites,
                    resources=item.resources,
                    milestones=item.milestones,
                    project=item.project,
                    notes=item.notes,
                    created_at=item.created_at,
                    updated_at=item.updated_at,
                )
            )
            stats["learning_plan_items_inserted"] += 1

    if missing_skills:
        if not dry_run:
            dst_db.rollback()
        raise RuntimeError(
            "Missing skills in target database taxonomy. Run migrate_listings.py first. "
            f"Missing count={len(missing_skills)}."
        )

    if dry_run:
        dst_db.rollback()
    else:
        dst_db.commit()

    return {"dry_run": dry_run, "include_demo": include_demo, **stats}


def main() -> None:
    parser = argparse.ArgumentParser(description="Safely migrate SkillCurrent student accounts (no admin, no refresh tokens).")
    parser.add_argument("--source-env", default="SOURCE_DATABASE_URL", help="Source DB env var (falls back to backend/.env DATABASE_URL).")
    parser.add_argument("--target-env", default="TARGET_DATABASE_URL", help="Target production DB env var.")
    parser.add_argument("--dry-run", action="store_true", help="Read-only preview without modifying target DB.")
    parser.add_argument("--exclude-demo", action="store_true", help="Skip the demo student account.")
    args = parser.parse_args()

    src_url = _read_db_url(args.source_env, allow_backend_dotenv=True)
    dst_url = _read_db_url(args.target_env, allow_backend_dotenv=False)

    src_engine, _, SrcSession = _make_session(src_url)
    dst_engine, dst_meta, DstSession = _make_session(dst_url)
    try:
        with SrcSession() as src_db, DstSession() as dst_db:
            src_db.execute(text("SET TRANSACTION READ ONLY")) if src_engine.url.get_backend_name() != "sqlite" else None
            if args.dry_run and dst_engine.url.get_backend_name() != "sqlite":
                dst_db.execute(text("SET TRANSACTION READ ONLY"))
            report = migrate_students(
                src_db,
                dst_db,
                dry_run=args.dry_run,
                include_demo=not args.exclude_demo,
            )
        print(json.dumps({"target_mode": dst_meta.get("connection_mode"), **report}, indent=2))
    except Exception as exc:
        print(json.dumps({"error": safe_db_error_summary(exc, dst_url)}, indent=2))
        sys.exit(1)
    finally:
        src_engine.dispose()
        dst_engine.dispose()


if __name__ == "__main__":
    main()
