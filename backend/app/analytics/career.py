"""Career gap analysis and learning-priority scoring.

The coverage score and the priority score are transparent weighted formulas.
They compare a user's skills with the skills observed in listings for the
selected target role. They are not a hiring probability.
"""
from __future__ import annotations

from collections import Counter, defaultdict
from datetime import datetime, timezone

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..models import CareerGapResult, CareerTarget, JobListing, JobSource, RoleSkillRequirement, Skill, UserSkill
from .engine import demand_rows, related_skills

PROFICIENCY_WEIGHT = {"beginner": 0.35, "intermediate": 0.65, "advanced": 0.9, "expert": 1.0}
REQUIRED_MIN_FREQUENCY = 5.0   # a skill must appear in at least 5% of role listings
REQUIRED_LIMIT = 30            # keep the requirement list focused

# Tier thresholds are based on the share of the target role's listings that
# mention the skill. They are descriptive labels for the sample, not hiring rules.
ESSENTIAL_FREQUENCY = 50.0
FREQUENT_FREQUENCY = 20.0

# Priority score weights (sum to 1.0).
WEIGHT_ROLE_RELEVANCE = 0.45
WEIGHT_MARKET_DEMAND = 0.20
WEIGHT_RELATEDNESS = 0.18
WEIGHT_DIFFICULTY = 0.12
WEIGHT_TIER = 0.05

METHODOLOGY = (
    "Required skills are the skills that appear in the listings for the selected role. The requirement "
    "frequency of a skill is the share of that role's listings that mention it; skills below 5% are not "
    "treated as requirements. Skills are labelled essential (>=50% of listings), frequently requested "
    "(20-49%) or optional (5-19%) from those frequencies. Strength is weighted by self-assessed "
    "proficiency: beginner 0.35, intermediate 0.65, advanced 0.90, expert 1.00. Coverage = the sum of "
    "(requirement frequency x strength) for the skills you have, divided by the sum of requirement "
    "frequencies of all requirements, x 100. Learning priority = "
    "45% requirement frequency in the target role + 20% current market demand + 18% relatedness to "
    "skills you already have + 12% lower difficulty first + 5% essential-skill bonus. "
    "A high coverage score means your skill profile matches this sample of listings; it is not a "
    "probability of being hired."
)

LIMITATIONS = (
    "The result depends on the listings in the current database and on your self-assessment. Sample data "
    "is labelled where it is used. Treat the score as a planning signal, not as a prediction. "
    "Role labels come from job titles, so a listing can be relevant to more than one role."
)


def skill_tier(frequency: float) -> str:
    if frequency >= ESSENTIAL_FREQUENCY:
        return "essential"
    if frequency >= FREQUENT_FREQUENCY:
        return "frequently_requested"
    return "optional"


def role_data_profile(db: Session, role_name: str) -> dict:
    """Sample size, sources, date range and last update for one role's listings."""
    rows = db.execute(
        select(JobListing, JobSource)
        .join(JobSource, JobSource.id == JobListing.source_id)
        .where(JobListing.role == role_name)
    ).all()
    if not rows:
        return {
            "sample_size": 0,
            "sources": [],
            "source_names": [],
            "posted_range": {"from": None, "to": None},
            "last_updated": None,
            "data_kind": "unknown",
        }

    source_counts: Counter[str] = Counter()
    source_last: dict[str, datetime | None] = {}
    source_kind: dict[str, str] = {}
    posted = []
    kinds = []
    for job, source in rows:
        source_counts[source.source_name] += 1
        previous = source_last.get(source.source_name)
        if previous is None or (source.last_imported_at is not None and source.last_imported_at > previous):
            source_last[source.source_name] = source.last_imported_at
        source_kind[source.source_name] = source.data_kind
        kinds.append(bool(job.is_sample))
        if job.posted_at is not None:
            posted.append(job.posted_at)

    sources = [
        {
            "source_name": name,
            "record_count": int(source_counts[name]),
            "data_kind": source_kind[name],
            "last_imported_at": source_last[name].isoformat() if source_last[name] is not None else None,
        }
        for name in sorted(source_counts)
    ]
    last_updated = max((value for value in source_last.values() if value is not None), default=None)
    if all(kinds):
        data_kind = "sample"
    elif any(kinds):
        data_kind = "mixed"
    else:
        data_kind = "real"

    return {
        "sample_size": len(rows),
        "sources": sources,
        "source_names": sorted(source_counts),
        "posted_range": {
            "from": min(posted).isoformat() if posted else None,
            "to": max(posted).isoformat() if posted else None,
        },
        "last_updated": last_updated.isoformat() if last_updated is not None else None,
        "data_kind": data_kind,
    }


def role_requirements(db: Session, role_name: str) -> tuple[list[dict], int]:
    """Requirement list for a role, ordered by frequency."""
    rows = db.execute(
        select(RoleSkillRequirement, Skill)
        .join(Skill, Skill.id == RoleSkillRequirement.skill_id)
        .where(RoleSkillRequirement.role_name == role_name)
        .order_by(RoleSkillRequirement.frequency.desc())
    ).all()
    requirements = []
    sample = 0
    for requirement, skill in rows:
        sample = max(sample, requirement.role_sample_size)
        if requirement.frequency < REQUIRED_MIN_FREQUENCY:
            continue
        frequency = float(requirement.frequency)
        requirements.append({
            "skill_id": skill.id,
            "skill_name": skill.canonical_name,
            "category": skill.category,
            "frequency": frequency,
            "listing_count": int(requirement.listing_count),
            "difficulty": skill.difficulty,
            "role_sample_size": int(requirement.role_sample_size),
            "tier": skill_tier(frequency),
        })
        if len(requirements) >= REQUIRED_LIMIT:
            break
    return requirements, sample


def _priority_label(score: float, frequency: float, tier: str) -> str:
    if tier == "essential" or frequency >= 50 or score >= 45:
        return "high"
    if tier == "frequently_requested" or frequency >= 20 or score >= 30:
        return "medium"
    return "low"


def analyse_gap(db: Session, target: CareerTarget, user_id: int) -> dict:
    """Compare a user's skills with the requirements of a role and store the result."""
    requirements, role_sample = role_requirements(db, target.role_name)
    profile = role_data_profile(db, target.role_name)
    owned = {
        us.skill_id: us.proficiency
        for us in db.scalars(select(UserSkill).where(UserSkill.user_id == user_id)).all()
    }
    skill_names = {s.id: s.canonical_name for s in db.scalars(select(Skill)).all()}
    demand_map = {
        row["skill_id"]: row for row in demand_rows(db, {}, limit=500)["items"]
    }

    db.execute(delete(CareerGapResult).where(CareerGapResult.target_id == target.id))

    possessed, insufficient, missing = [], [], []
    numerator = denominator = 0.0

    for req in requirements:
        frequency = req["frequency"]
        denominator += frequency
        tier = req["tier"]
        proficiency = owned.get(req["skill_id"])
        weight = PROFICIENCY_WEIGHT.get(proficiency, 0.0) if proficiency else 0.0
        demand = demand_map.get(req["skill_id"], {})
        demand_pct = float(demand.get("demand_percentage", 0.0))

        related = related_skills(db, req["skill_id"], limit=8)
        owned_names = {skill_names.get(sid) for sid in owned}
        related_owned = [r["skill_name"] for r in related if r["skill_name"] in owned_names]
        relation_score = min(1.0, len(related_owned) / 4)

        difficulty_factor = (4 - int(req["difficulty"])) / 3
        tier_bonus = 0.05 if tier == "essential" else (0.025 if tier == "frequently_requested" else 0.0)
        priority_score = round(
            100 * (
                WEIGHT_ROLE_RELEVANCE * (frequency / 100)
                + WEIGHT_MARKET_DEMAND * (demand_pct / 100)
                + WEIGHT_RELATEDNESS * relation_score
                + WEIGHT_DIFFICULTY * difficulty_factor
                + WEIGHT_TIER * tier_bonus
            ), 2,
        )

        components = {
            "role_relevance": round(frequency, 2),
            "market_demand": round(demand_pct, 2),
            "relatedness": round(relation_score, 3),
            "difficulty": round(difficulty_factor, 3),
            "tier_bonus": round(tier_bonus, 3),
            "weights": {
                "role_relevance": WEIGHT_ROLE_RELEVANCE,
                "market_demand": WEIGHT_MARKET_DEMAND,
                "relatedness": WEIGHT_RELATEDNESS,
                "difficulty": WEIGHT_DIFFICULTY,
                "tier": WEIGHT_TIER,
            },
        }

        if proficiency in {"advanced", "expert"}:
            gap_level = "possessed"
            numerator += frequency * weight
            explanation = (
                f"{req['skill_name']} is {tier.replace('_', ' ')} for {target.role_name}: it appears in "
                f"{frequency:.1f}% of {role_sample} listings ({req['listing_count']} of "
                f"{req['role_sample_size']}). You already list it at {proficiency} level, so this "
                f"requirement is covered. Market demand in the current sample is {demand_pct:.1f}%."
            )
            priority = None
        elif proficiency in {"beginner", "intermediate"}:
            gap_level = "insufficient"
            numerator += frequency * weight
            explanation = (
                f"{req['skill_name']} is {tier.replace('_', ' ')} for {target.role_name}: it appears in "
                f"{frequency:.1f}% of {role_sample} listings ({req['listing_count']} of "
                f"{req['role_sample_size']}). You list it at {proficiency} level, which counts as partial "
                f"coverage ({weight:.2f} strength). Market demand is {demand_pct:.1f}%. "
                + ("It is frequently listed with your " + ", ".join(related_owned[:3]) + ". "
                   if related_owned else "")
                + "Deepening this skill would raise your coverage."
            )
            priority = _priority_label(priority_score, frequency, tier)
        else:
            gap_level = "missing"
            reasons = [
                f"{req['skill_name']} is {tier.replace('_', ' ')} for {target.role_name}: it appears in "
                f"{frequency:.1f}% of {role_sample} listings ({req['listing_count']} of "
                f"{req['role_sample_size']}).",
                f"Market demand in the current sample is {demand_pct:.1f}%.",
            ]
            if related_owned:
                reasons.append("It is frequently listed with your " + ", ".join(related_owned[:3]) + ".")
            if req["difficulty"] == 1:
                reasons.append("Entry-friendly difficulty, so it is a quick win.")
            elif req["difficulty"] == 3:
                reasons.append("Specialised difficulty, so plan more time for it.")
            if tier == "essential":
                reasons.append("It is an essential requirement for this role in the current sample.")
            elif tier == "optional":
                reasons.append("It is an optional requirement in the current sample.")
            reasons.append("You do not currently list this skill.")
            explanation = " ".join(reasons)
            priority = _priority_label(priority_score, frequency, tier)

        item = {
            "skill_id": req["skill_id"],
            "skill_name": req["skill_name"],
            "category": req["category"],
            "gap_level": gap_level,
            "priority": priority,
            "tier": tier,
            "requirement_frequency": frequency,
            "priority_score": priority_score,
            "priority_components": components,
            "explanation": explanation,
            "proficiency": proficiency,
            "demand_percentage": demand_pct,
            "listing_count": req["listing_count"],
            "related_to_owned": related_owned[:4],
        }
        db.add(CareerGapResult(
            target_id=target.id,
            skill_id=req["skill_id"],
            gap_level=gap_level,
            priority=priority,
            requirement_frequency=frequency,
            priority_score=priority_score,
            explanation=explanation,
        ))
        if gap_level == "possessed":
            possessed.append(item)
        elif gap_level == "insufficient":
            insufficient.append(item)
        else:
            missing.append(item)

    coverage = round(numerator / denominator * 100, 1) if denominator else 0.0
    target.last_coverage = coverage
    target.last_analyzed_at = datetime.now(timezone.utc)
    db.commit()

    ordered = lambda rows: sorted(rows, key=lambda r: (-r["requirement_frequency"], r["skill_name"]))  # noqa: E731
    missing = sorted(missing, key=lambda r: (-r["priority_score"], -r["requirement_frequency"], r["skill_name"]))
    insufficient = sorted(insufficient, key=lambda r: (-r["priority_score"], -r["requirement_frequency"], r["skill_name"]))
    priorities = {
        "high": [r for r in missing + insufficient if r["priority"] == "high"],
        "medium": [r for r in missing + insufficient if r["priority"] == "medium"],
        "low": [r for r in missing + insufficient if r["priority"] == "low"],
    }

    return {
        "target_id": target.id,
        "role_name": target.role_name,
        "role_sample_size": role_sample,
        "coverage_score": coverage,
        "coverage_breakdown": {
            "requirements_considered": len(requirements),
            "possessed": len(possessed),
            "insufficient": len(insufficient),
            "missing": len(missing),
            "weighted_strength": round(numerator / denominator, 3) if denominator else 0.0,
            "total_requirement_frequency": round(denominator, 1),
            "min_requirement_frequency": REQUIRED_MIN_FREQUENCY,
            "essential_count": sum(1 for r in requirements if r["tier"] == "essential"),
            "frequently_requested_count": sum(1 for r in requirements if r["tier"] == "frequently_requested"),
            "optional_count": sum(1 for r in requirements if r["tier"] == "optional"),
        },
        "data_profile": profile,
        "possessed": ordered(possessed),
        "insufficient": insufficient,
        "missing": missing,
        "priorities": priorities,
        "methodology": METHODOLOGY,
        "limitations": LIMITATIONS,
    }
