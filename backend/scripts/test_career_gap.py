"""Test career gap analysis across five roles for the demo user.

Run from backend:
    PYTHONPATH=. .venv/Scripts/python.exe scripts/test_career_gap.py
"""
from __future__ import annotations

from app.analytics.career import analyse_gap
from app.database import SessionLocal
from app.models import CareerTarget, Skill, UserSkill

USER_ID = 2
ROLES = ["Full Stack Developer", "Data Engineer", "DevOps Engineer", "Security Engineer", "Data Analyst"]

db = SessionLocal()
try:
    owned_ids = {us.skill_id for us in db.query(UserSkill).filter(UserSkill.user_id == USER_ID).all()}
    owned_names = sorted(s.canonical_name for s in db.query(Skill).filter(Skill.id.in_(owned_ids)).all())
    print(f"Demo user owns {len(owned_ids)} skills: {', '.join(owned_names)}")

    for role in ROLES:
        target = db.query(CareerTarget).filter(CareerTarget.user_id == USER_ID, CareerTarget.role_name == role).first()
        created = False
        if target is None:
            target = CareerTarget(user_id=USER_ID, role_name=role)
            db.add(target)
            db.commit()
            db.refresh(target)
            created = True

        result = analyse_gap(db, target, USER_ID)
        profile = result["data_profile"]
        print("\n" + "=" * 90)
        print(f"ROLE: {role}")
        print(f"Coverage: {result['coverage_score']}% | requirements: {result['coverage_breakdown']['requirements_considered']} "
              f"(essential {result['coverage_breakdown']['essential_count']}, frequent "
              f"{result['coverage_breakdown']['frequently_requested_count']}, optional "
              f"{result['coverage_breakdown']['optional_count']})")
        print(f"Sample: {profile['sample_size']} listings | sources: {', '.join(profile['source_names'])} | "
              f"posted {profile['posted_range']['from']} to {profile['posted_range']['to']} | "
              f"last updated {profile['last_updated']} | kind {profile['data_kind']}")
        print("Top missing recommendations:")
        for item in result["missing"][:5]:
            print(f"  - {item['skill_name']} [{item['tier']}, {item['priority']}]: "
                  f"role {item['requirement_frequency']:.1f}%, market {item['demand_percentage']:.1f}%, "
                  f"score {item['priority_score']:.1f}")
            print(f"      why: {item['explanation'][:180]}")
        print("High priority count:", len(result["priorities"]["high"]))

        if created:
            db.delete(target)
            db.commit()
finally:
    db.close()
PY