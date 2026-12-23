"""Seed the database: taxonomy, sample dataset, demo accounts.

Run with:  .venv/Scripts/python.exe -m app.seed      (from the backend folder)
"""
from __future__ import annotations

from sqlalchemy import select

from .config import ADMIN_EMAIL, ADMIN_PASSWORD, DEMO_EMAIL, DEMO_PASSWORD, SEED_DEMO_ACCOUNT
from .database import Base, SessionLocal, engine
from .models import Skill, User, UserSkill
from .security import hash_password
from .services import ingest

DEMO_SKILLS = [("Python", "intermediate"), ("Java", "beginner"), ("SQL", "intermediate"),
               ("Git", "intermediate"), ("HTML", "advanced"), ("Pandas", "beginner")]


def create_accounts(db) -> dict:
    created = {}
    accounts = [
        ("Platform Admin", ADMIN_EMAIL, ADMIN_PASSWORD, "admin", "senior"),
    ]
    if SEED_DEMO_ACCOUNT:
        accounts.append(("Demo Student", DEMO_EMAIL, DEMO_PASSWORD, "student", "entry"))
    for name, email, password, role, level in accounts:
        user = db.scalar(select(User).where(User.email == email))
        if user is None:
            user = User(name=name, email=email, password_hash=hash_password(password), role=role,
                        email_verified=True,
                        experience_level=level, preferred_role="Full Stack Developer",
                        preferred_location="Bengaluru, IN",
                        career_goals="Become job-ready as a full stack developer.")
            db.add(user)
            db.commit()
            db.refresh(user)
            created[email] = "created"
        else:
            # Do not reset passwords on startup; keep existing credentials.
            created[email] = "existing"

    demo = db.scalar(select(User).where(User.email == DEMO_EMAIL))
    if demo is not None and not db.scalar(select(UserSkill).where(UserSkill.user_id == demo.id)):
        for name, proficiency in DEMO_SKILLS:
            skill = db.scalar(select(Skill).where(Skill.canonical_name == name))
            if skill is not None:
                db.add(UserSkill(user_id=demo.id, skill_id=skill.id, proficiency=proficiency))
        db.commit()
    return created


def main() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        created = ingest.ensure_taxonomy(db)
        print(f"Taxonomy ready ({created} new skills).")
        summary = ingest.seed_sample_dataset(db)
        print(f"Sample dataset: {summary}")
        accounts = create_accounts(db)
        print(f"Accounts: {accounts}")
        print("Accounts created or verified. Credentials are not printed for security.")
    finally:
        db.close()


if __name__ == "__main__":
    main()
