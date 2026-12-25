"""Analytics engine.

All numbers are computed from rows in the database. Pandas is used for the
grouping work, NetworkX for graph metrics. No value is hard-coded.
"""
from __future__ import annotations

from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from itertools import combinations

import networkx as nx
import pandas as pd
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from ..models import (
    ExtractedSkill,
    JobListing,
    JobSource,
    RoleSkillRequirement,
    Skill,
    SkillDemandSnapshot,
    SkillRelationship,
)

LIMITATIONS = (
    "These figures describe the listings in the current sample only. They are not a forecast of the whole "
    "job market. Small samples produce unstable percentages."
)


def _period(d: date) -> str:
    return f"{d.year:04d}-{d.month:02d}"


def load_frames(db: Session) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Load listings, extracted skills and skills as pandas frames."""
    def frame(columns: list, stmt) -> pd.DataFrame:
        rows = db.execute(stmt).all()
        return pd.DataFrame([dict(r._mapping) for r in rows], columns=columns)

    jobs = frame(
        ["id", "title", "role", "location", "experience_level", "posted_at", "source_id",
         "is_sample", "source_url"],
        select(
            JobListing.id, JobListing.title, JobListing.role, JobListing.location,
            JobListing.experience_level, JobListing.posted_at, JobListing.source_id,
            JobListing.is_sample, JobListing.source_url,
        ),
    )
    extracted = frame(
        ["job_id", "skill_id", "confidence", "original_phrase", "method"],
        select(ExtractedSkill.job_id, ExtractedSkill.skill_id, ExtractedSkill.confidence,
               ExtractedSkill.original_phrase, ExtractedSkill.method),
    )
    skills = frame(
        ["id", "canonical_name", "category", "difficulty"],
        select(Skill.id, Skill.canonical_name, Skill.category, Skill.difficulty),
    )
    if not jobs.empty:
        jobs["posted_at"] = pd.to_datetime(jobs["posted_at"])
        jobs["period"] = jobs["posted_at"].dt.strftime("%Y-%m")
    return jobs, extracted, skills


def _filter_jobs(jobs: pd.DataFrame, filters: dict) -> pd.DataFrame:
    df = jobs
    if filters.get("role"):
        df = df[df["role"] == filters["role"]]
    if filters.get("location"):
        df = df[df["location"] == filters["location"]]
    if filters.get("experience_level"):
        df = df[df["experience_level"] == filters["experience_level"]]
    if filters.get("source_id"):
        df = df[df["source_id"] == filters["source_id"]]
    if filters.get("date_from"):
        df = df[df["posted_at"] >= pd.Timestamp(filters["date_from"])]
    if filters.get("date_to"):
        df = df[df["posted_at"] <= pd.Timestamp(filters["date_to"])]
    return df


def _merge(jobs: pd.DataFrame, extracted: pd.DataFrame, skills: pd.DataFrame) -> pd.DataFrame:
    if jobs.empty or extracted.empty:
        return pd.DataFrame(columns=["job_id", "skill_id", "canonical_name", "category", "period", "role",
                                     "location", "experience_level", "difficulty", "confidence"])
    merged = extracted.merge(jobs[["id", "period", "role", "location", "experience_level"]],
                             left_on="job_id", right_on="id", how="inner")
    merged = merged.merge(skills[["id", "canonical_name", "category", "difficulty"]],
                          left_on="skill_id", right_on="id", how="inner")
    return merged


def demand_rows(
    db: Session,
    filters: dict | None = None,
    *,
    limit: int = 500,
    _frames: tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame] | None = None,
) -> dict:
    """Skill demand percentages for the selected sample."""
    filters = filters or {}
    jobs, extracted, skills = _frames if _frames is not None else load_frames(db)
    filtered = _filter_jobs(jobs, filters)
    merged = _merge(filtered, extracted, skills)
    sample_size = int(filtered["id"].nunique()) if not filtered.empty else 0

    if sample_size == 0 or merged.empty:
        return {"sample_size": 0, "items": [], "date_range": {}, "categories": [], "roles": []}
    if filters.get("category"):
        merged = merged[merged["category"] == filters["category"]]

    grouped = (
        merged.groupby(["skill_id", "canonical_name", "category"])
        .agg(count=("job_id", "nunique"))
        .reset_index()
        .sort_values("count", ascending=False)
        .head(limit)
    )
    grouped["demand_percentage"] = (grouped["count"] / sample_size * 100).round(2)

    # previous comparable window, computed from the same filtered sample
    previous: dict[int, float] = {}
    previous_sample = 0
    comparison_basis = "previous period of equal length"
    if not filtered.empty:
        start = filtered["posted_at"].min()
        end = filtered["posted_at"].max()
        window = (end - start).days + 1
        prev_start = start - timedelta(days=window)
        prev_jobs = filtered[(filtered["posted_at"] >= prev_start) & (filtered["posted_at"] < start)]
        previous_sample = int(prev_jobs["id"].nunique())
        if previous_sample == 0:
            # no data older than the sample: use the earlier half of the range instead
            midpoint = start + (end - start) / 2
            prev_jobs = filtered[filtered["posted_at"] < midpoint]
            previous_sample = int(prev_jobs["id"].nunique())
            comparison_basis = ("earlier half of the selected date range (no older data is available)")
        if previous_sample:
            prev_merged = _merge(prev_jobs, extracted, skills)
            counts = prev_merged.groupby("skill_id")["job_id"].nunique()
            previous = {int(k): round(float(v) / previous_sample * 100, 2) for k, v in counts.items()}

    items = []
    for row in grouped.itertuples():
        prev = previous.get(int(row.skill_id))
        change_pp = round(row.demand_percentage - prev, 2) if prev is not None else None
        change_pct = round((row.demand_percentage - prev) / prev * 100, 1) if prev else None
        items.append(
            {
                "skill_id": int(row.skill_id),
                "skill_name": row.canonical_name,
                "category": row.category,
                "count": int(row.count),
                "demand_percentage": float(row.demand_percentage),
                "previous_percentage": prev,
                "change_pp": change_pp,
                "change_percentage": change_pct,
            }
        )

    date_range = {
        "from": filtered["posted_at"].min().date().isoformat() if not filtered.empty else None,
        "to": filtered["posted_at"].max().date().isoformat() if not filtered.empty else None,
    }
    return {
        "sample_size": sample_size,
        "previous_sample": previous_sample,
        "comparison_basis": comparison_basis,
        "items": items,
        "date_range": date_range,
    }


def demand_breakdown(
    db: Session,
    filters: dict | None = None,
    *,
    _frames: tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame] | None = None,
) -> dict:
    """Category, role, location and monthly distributions for the dashboard."""
    filters = filters or {}
    jobs, extracted, skills = _frames if _frames is not None else load_frames(db)
    filtered = _filter_jobs(jobs, filters)
    merged = _merge(filtered, extracted, skills)

    categories = (
        merged.groupby("category")["job_id"].nunique().sort_values(ascending=False)
        if not merged.empty else pd.Series(dtype=int)
    )
    roles = (
        filtered.dropna(subset=["role"]).groupby("role")["id"].nunique().sort_values(ascending=False)
        if not filtered.empty else pd.Series(dtype=int)
    )
    locations = (
        filtered.dropna(subset=["location"]).groupby("location")["id"].nunique().sort_values(ascending=False)
        if not filtered.empty else pd.Series(dtype=int)
    )
    levels = (
        filtered.dropna(subset=["experience_level"]).groupby("experience_level")["id"].nunique()
        if not filtered.empty else pd.Series(dtype=int)
    )

    monthly = []
    if not filtered.empty:
        for period, group in filtered.groupby("period"):
            monthly.append({
                "period": period,
                "listings": int(group["id"].nunique()),
                "skills": int(merged[merged["period"] == period]["skill_id"].nunique()) if not merged.empty else 0,
            })
        monthly.sort(key=lambda r: r["period"])

    return {
        "categories": [{"name": str(k), "count": int(v)} for k, v in categories.items()],
        "roles": [{"name": str(k), "count": int(v)} for k, v in roles.items()],
        "locations": [{"name": str(k), "count": int(v)} for k, v in locations.items()],
        "experience_levels": [{"name": str(k), "count": int(v)} for k, v in levels.items()],
        "monthly": monthly,
    }


def skill_trend(db: Session, skill_id: int, filters: dict | None = None) -> list[dict]:
    """Month-by-month demand for one skill, recomputed from the selected sample."""
    filters = filters or {}
    jobs, extracted, skills = load_frames(db)
    filtered = _filter_jobs(jobs, filters)
    if filtered.empty:
        return []
    merged = _merge(filtered, extracted, skills)
    merged = merged[merged["skill_id"] == skill_id]
    sample_by_period = filtered.groupby("period")["id"].nunique().to_dict()
    hits = merged.groupby("period")["job_id"].nunique().to_dict()
    points = []
    for period in sorted(sample_by_period):
        sample = int(sample_by_period[period])
        count = int(hits.get(period, 0))
        points.append({
            "period": str(period),
            "count": count,
            "sample_size": sample,
            "demand_percentage": round(count / sample * 100, 2) if sample else 0.0,
        })
    return points


def top_skill_series(db: Session, filters: dict | None = None, *, top_n: int = 5) -> list[dict]:
    """Monthly trend lines for the top N skills of the current sample."""
    demand = demand_rows(db, filters, limit=top_n)
    series = []
    for item in demand["items"]:
        series.append({
            "skill_id": item["skill_id"],
            "skill_name": item["skill_name"],
            "points": skill_trend(db, item["skill_id"], filters),
        })
    return series


def emerging_skills(
    db: Session,
    *,
    recent_days: int = 90,
    min_sample: int = 10,
    _frames: tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame] | None = None,
) -> dict:
    """Compare two equal-length windows and classify skill movement."""
    jobs, extracted, skills = _frames if _frames is not None else load_frames(db)
    if jobs.empty or extracted.empty:
        return {"items": [], "window_recent": {}, "window_previous": {}, "min_sample_threshold": min_sample}

    anchor = jobs["posted_at"].max()
    recent_start = anchor - timedelta(days=recent_days - 1)
    previous_start = recent_start - timedelta(days=recent_days)

    recent_jobs = jobs[jobs["posted_at"] >= recent_start]
    previous_jobs = jobs[(jobs["posted_at"] >= previous_start) & (jobs["posted_at"] < recent_start)]
    recent_sample = int(recent_jobs["id"].nunique())
    previous_sample = int(previous_jobs["id"].nunique())

    recent_counts = _merge(recent_jobs, extracted, skills).groupby(["skill_id"]).agg(
        name=("canonical_name", "first"), category=("category", "first"),
        count=("job_id", "nunique"),
    )
    previous_counts = _merge(previous_jobs, extracted, skills).groupby(["skill_id"]).agg(
        count=("job_id", "nunique")
    )

    items = []
    for skill_id, row in recent_counts.iterrows():
        recent_count = int(row["count"])
        prev_count = int(previous_counts.loc[skill_id, "count"]) if skill_id in previous_counts.index else 0
        recent_pct = round(recent_count / recent_sample * 100, 2) if recent_sample else 0.0
        prev_pct = round(prev_count / previous_sample * 100, 2) if previous_sample else 0.0
        change = round(recent_pct - prev_pct, 2)
        growth = round(change / prev_pct * 100, 1) if prev_pct else None

        if recent_sample < min_sample or previous_sample < min_sample:
            continue
        if prev_count == 0 and recent_count >= 3:
            status = "new"
            explanation = (f"First observed in the last {recent_days} days: {recent_count} of {recent_sample} "
                           f"listings, and no mentions in the previous window.")
        elif recent_count < 2:
            continue
        elif change >= 2 and (growth is None or growth >= 15):
            status = "emerging"
            explanation = (f"Demand rose from {prev_pct}% to {recent_pct}% of listings (+{change} pp) "
                           f"between the two {recent_days}-day windows.")
        elif change <= -2:
            status = "declining"
            explanation = (f"Demand fell from {prev_pct}% to {recent_pct}% of listings ({change} pp) "
                           f"between the two {recent_days}-day windows.")
        else:
            status = "stable"
            explanation = f"Demand is {recent_pct}% of listings, a change of {change} pp against the previous window."
        items.append({
            "skill_id": int(skill_id),
            "skill_name": str(row["name"]),
            "category": str(row["category"]),
            "recent_percentage": recent_pct,
            "previous_percentage": prev_pct,
            "change_pp": change,
            "growth_pct": growth,
            "recent_sample": recent_sample,
            "previous_sample": previous_sample,
            "recent_count": recent_count,
            "previous_count": prev_count,
            "status": status,
            "explanation": explanation,
        })

    items.sort(key=lambda r: (r["status"] not in {"emerging", "new"}, -abs(r["change_pp"])))
    return {
        "items": items,
        "window_recent": {"start": recent_start.date().isoformat(), "end": anchor.date().isoformat(),
                          "sample": recent_sample},
        "window_previous": {"start": previous_start.date().isoformat(),
                            "end": (recent_start - timedelta(days=1)).date().isoformat(),
                            "sample": previous_sample},
        "min_sample_threshold": min_sample,
    }


def build_snapshots(db: Session) -> None:
    """Recompute monthly skill demand snapshots and store them."""
    jobs, extracted, skills = load_frames(db)
    db.execute(delete(SkillDemandSnapshot))
    if jobs.empty or extracted.empty:
        db.commit()
        return
    merged = _merge(jobs, extracted, skills)
    sample_by_period = jobs.groupby("period")["id"].nunique().to_dict()
    grouped = merged.groupby(["skill_id", "period"])["job_id"].nunique()
    for (skill_id, period), count in grouped.items():
        sample = int(sample_by_period.get(period, 0))
        if not sample:
            continue
        db.add(SkillDemandSnapshot(
            skill_id=int(skill_id), period=str(period), count=int(count), sample_size=sample,
            demand_percentage=round(int(count) / sample * 100, 2),
        ))
    db.commit()


def build_role_requirements(db: Session) -> None:
    """Rebuild role -> skill requirement frequencies from role-labelled listings."""
    jobs, extracted, skills = load_frames(db)
    db.execute(delete(RoleSkillRequirement))
    if jobs.empty or extracted.empty:
        db.commit()
        return
    merged = _merge(jobs, extracted, skills)
    merged = merged.dropna(subset=["role"])
    role_totals = jobs.dropna(subset=["role"]).groupby("role")["id"].nunique().to_dict()
    grouped = merged.groupby(["role", "skill_id", "canonical_name"])["job_id"].nunique()
    for (role, skill_id, name), count in grouped.items():
        total = int(role_totals.get(role, 0))
        if not total:
            continue
        db.add(RoleSkillRequirement(
            role_name=str(role), skill_id=int(skill_id), listing_count=int(count),
            role_sample_size=total, frequency=round(int(count) / total * 100, 2),
        ))
    db.commit()


def build_relationships(db: Session, *, min_support: int = 2) -> None:
    """Recompute pairwise skill co-occurrence (Jaccard strength)."""
    jobs, extracted, skills = load_frames(db)
    db.execute(delete(SkillRelationship))
    if jobs.empty or extracted.empty:
        db.commit()
        return
    per_job: dict[int, set[int]] = defaultdict(set)
    for row in extracted.itertuples():
        per_job[int(row.job_id)].add(int(row.skill_id))
    pair_counts: Counter[tuple[int, int]] = Counter()
    skill_counts: Counter[int] = Counter()
    for skill_ids in per_job.values():
        for skill_id in skill_ids:
            skill_counts[skill_id] += 1
        for a, b in combinations(sorted(skill_ids), 2):
            pair_counts[(a, b)] += 1
    for (a, b), count in pair_counts.items():
        if count < min_support:
            continue
        union = skill_counts[a] + skill_counts[b] - count
        strength = round(count / union, 4) if union else 0.0
        db.add(SkillRelationship(skill_a_id=a, skill_b_id=b, co_occurrence_count=count, strength=strength))
    db.commit()


def graph_view(db: Session, *, role: str | None = None, category: str | None = None,
               min_strength: float = 0.0, limit_nodes: int = 40) -> dict:
    """Build a graph view of skill co-occurrence, filtered by role or category."""
    jobs, extracted, skills = load_frames(db)
    if jobs.empty or extracted.empty:
        return {"nodes": [], "edges": [], "sample_size": 0,
                "method": "Pairwise co-occurrence across listings (Jaccard index)."}
    if role:
        keep = set(jobs.loc[jobs["role"] == role, "id"].tolist())
        extracted = extracted[extracted["job_id"].isin(keep)]
        jobs = jobs[jobs["id"].isin(keep)]
    if category:
        allowed = set(skills.loc[skills["category"] == category, "id"].tolist())
        extracted = extracted[extracted["skill_id"].isin(allowed)]

    per_job: dict[int, set[int]] = defaultdict(set)
    for row in extracted.itertuples():
        per_job[int(row.job_id)].add(int(row.skill_id))
    counts: Counter[int] = Counter()
    pairs: Counter[tuple[int, int]] = Counter()
    for skill_ids in per_job.values():
        for skill_id in skill_ids:
            counts[skill_id] += 1
        for a, b in combinations(sorted(skill_ids), 2):
            pairs[(a, b)] += 1

    top_nodes = {sid for sid, _ in counts.most_common(limit_nodes)}
    meta = {int(r.id): (r.canonical_name, r.category) for r in skills.itertuples()}
    nodes = [
        {"id": sid, "label": meta[sid][0], "category": meta[sid][1], "listing_count": counts[sid]}
        for sid in top_nodes if sid in meta
    ]
    edges = []
    for (a, b), count in pairs.items():
        if a not in top_nodes or b not in top_nodes:
            continue
        union = counts[a] + counts[b] - count
        strength = round(count / union, 4) if union else 0.0
        if strength < min_strength:
            continue
        edges.append({"source": a, "target": b, "co_occurrence": count, "strength": strength})
    edges.sort(key=lambda e: -e["co_occurrence"])
    return {
        "nodes": nodes,
        "edges": edges[:400],
        "sample_size": len(per_job),
        "method": "Edges are pairwise co-occurrence counts in the selected listings. "
                  "Strength is the Jaccard index (shared listings / listings with either skill). "
                  "Co-occurrence does not prove that one skill is a prerequisite of the other.",
    }


def related_skills(db: Session, skill_id: int, *, limit: int = 8) -> list[dict]:
    """Skills that appear with the given skill, with lift against independence."""
    jobs, extracted, skills = load_frames(db)
    if jobs.empty or extracted.empty:
        return []
    total_jobs = int(jobs["id"].nunique())
    skill_counts = extracted.groupby("skill_id")["job_id"].nunique().to_dict()
    own = int(skill_counts.get(skill_id, 0))
    if not own:
        return []
    with_own = set(extracted.loc[extracted["skill_id"] == skill_id, "job_id"].tolist())
    others = extracted[extracted["job_id"].isin(with_own) & (extracted["skill_id"] != skill_id)]
    co = others.groupby("skill_id")["job_id"].nunique().sort_values(ascending=False).head(limit)
    names = {int(r.id): (r.canonical_name, r.category) for r in skills.itertuples()}
    results = []
    for other_id, count in co.items():
        other_count = int(skill_counts.get(int(other_id), 0))
        if other_count == 0:
            continue
        union = own + other_count - int(count)
        strength = int(count) / union if union else 0.0
        expected = own * other_count / total_jobs if total_jobs else 0
        lift = round(int(count) / expected, 2) if expected else 0.0
        results.append({
            "skill_id": int(other_id),
            "skill_name": names.get(int(other_id), ("unknown", "unknown"))[0],
            "category": names.get(int(other_id), ("unknown", "unknown"))[1],
            "co_occurrence": int(count),
            "strength": round(strength, 4),
            "confidence_pct": round(int(count) / own * 100, 2),
            "lift": lift,
        })
    return results


def graph_metrics(db: Session) -> dict:
    """NetworkX summary of the co-occurrence graph."""
    view = graph_view(db, limit_nodes=60)
    graph = nx.Graph()
    for node in view["nodes"]:
        graph.add_node(node["id"], label=node["label"])
    for edge in view["edges"]:
        graph.add_edge(edge["source"], edge["target"], weight=edge["co_occurrence"])
    if graph.number_of_nodes() == 0:
        return {"nodes": 0, "edges": 0, "communities": [], "density": 0.0, "top_bridges": []}
    communities = []
    try:
        for group in nx.community.greedy_modularity_communities(graph, weight="weight"):
            labels = [graph.nodes[n]["label"] for n in group]
            communities.append(sorted(labels)[:8])
    except Exception:  # pragma: no cover
        communities = []
    centrality = nx.degree_centrality(graph)
    top_bridges = [
        {"skill": graph.nodes[n]["label"], "centrality": round(c, 3)}
        for n, c in sorted(centrality.items(), key=lambda kv: -kv[1])[:5]
    ]
    return {
        "nodes": graph.number_of_nodes(),
        "edges": graph.number_of_edges(),
        "density": round(nx.density(graph), 4),
        "communities": communities[:5],
        "top_bridges": top_bridges,
    }


def role_overview(db: Session, *, limit: int = 30) -> list[dict]:
    """Every role with its sample size, top skills and experience mix."""
    jobs, extracted, skills = load_frames(db)
    if jobs.empty:
        return []
    merged = _merge(jobs, extracted, skills)
    output = []
    for role, group in jobs.dropna(subset=["role"]).groupby("role"):
        total = int(group["id"].nunique())
        role_merged = merged[merged["role"] == role]
        top = (
            role_merged.groupby(["skill_id", "canonical_name", "category"])["job_id"].nunique()
            .sort_values(ascending=False).head(12)
        )
        levels = group.groupby("experience_level")["id"].nunique().sort_values(ascending=False)
        role_jobs = jobs[jobs["role"] == role]
        source_ids = role_jobs["source_id"].dropna().unique().tolist() if "source_id" in role_jobs else []
        source_rows = db.scalars(select(JobSource).where(JobSource.id.in_(source_ids))).all() if source_ids else []
        source_names = sorted({str(s.source_name) for s in source_rows})
        posted = pd.to_datetime(role_jobs["posted_at"]).dropna()
        last_updated = None
        if source_rows:
            last_updated = max((s.last_imported_at for s in source_rows if s.last_imported_at), default=None)
        output.append({
            "role_name": str(role),
            "listing_count": total,
            "sources": source_names,
            "posted_range": {
                "from": posted.min().date().isoformat() if not posted.empty else None,
                "to": posted.max().date().isoformat() if not posted.empty else None,
            },
            "last_updated": last_updated.isoformat() if last_updated is not None else None,
            "top_skills": [
                {"skill_id": int(idx[0]), "skill_name": idx[1], "category": idx[2],
                 "frequency": round(int(count) / total * 100, 2), "listing_count": int(count)}
                for idx, count in top.items()
            ],
            "experience_levels": [{"name": str(k), "count": int(v)} for k, v in levels.items()],
        })
    output.sort(key=lambda r: -r["listing_count"])
    return output[:limit]


def compare_roles(db: Session, roles: list[str]) -> dict:
    """Compare skill demand across two or more roles."""
    overview = {r["role_name"]: r for r in role_overview(db, limit=100)}
    selected = [overview[r] for r in roles if r in overview]
    if not selected:
        return {"roles": [], "shared_skills": [], "unique_skills": {}, "methodology": ""}
    skill_sets = [{s["skill_name"]: s for s in role["top_skills"]} for role in selected]
    shared: dict[str, dict] = {}
    for skill in skill_sets[0]:
        if all(skill in other for other in skill_sets[1:]):
            shared[skill] = {
                "skill_name": skill,
                "frequencies": {role["role_name"]: s[skill]["frequency"] for role, s in zip(selected, skill_sets)},
            }
    unique: dict[str, list[dict]] = {}
    for role, own in zip(selected, skill_sets):
        others = set().union(*[set(s) for s in skill_sets if s is not own]) if len(skill_sets) > 1 else set()
        unique[role["role_name"]] = [
            {"skill_name": s["skill_name"], "frequency": s["frequency"], "listing_count": s["listing_count"]}
            for name, s in own.items() if name not in others
        ]
    return {
        "roles": [{k: v for k, v in role.items() if k != "top_skills"} | {"skills": role["top_skills"]}
                  for role in selected],
        "shared_skills": sorted(shared.values(), key=lambda r: -max(r["frequencies"].values()))[:15],
        "unique_skills": unique,
        "methodology": ("Requirements come from the listings labelled with each role. Frequency is the share "
                        "of that role's listings that mention the skill. Only the top skills of each role are "
                        "compared, so 'unique' means 'not in the top list of the other selected roles'."),
    }


def dataset_summary(
    db: Session,
    *,
    _frames: tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame] | None = None,
) -> dict:
    """Headline metrics for the dashboard header and overview tiles."""
    jobs, extracted, skills = _frames if _frames is not None else load_frames(db)
    sources = db.scalars(select(JobSource)).all()
    total_jobs = int(jobs["id"].nunique()) if not jobs.empty else 0
    unique_skills = int(extracted["skill_id"].nunique()) if not extracted.empty else 0
    latest = jobs["posted_at"].max().date().isoformat() if not jobs.empty else None
    earliest = jobs["posted_at"].min().date().isoformat() if not jobs.empty else None
    last_update = max((s.last_imported_at for s in sources if s.last_imported_at), default=None)
    roles = int(jobs["role"].nunique()) if not jobs.empty else 0
    return {
        "total_listings": total_jobs,
        "unique_skills": unique_skills,
        "taxonomy_skills": int(len(skills)),
        "roles_analysed": roles,
        "sources": len(sources),
        "latest_listing": latest,
        "earliest_listing": earliest,
        "last_update": last_update.isoformat() if isinstance(last_update, (datetime,)) else last_update,
        "sample_listings": int(jobs[jobs["is_sample"]].shape[0]) if not jobs.empty else 0,
        "real_listings": int((~jobs["is_sample"].astype(bool)).sum()) if not jobs.empty else 0,
        "avg_skills_per_listing": round(len(extracted) / total_jobs, 2) if total_jobs else 0.0,
        "data_kind": "sample" if not jobs.empty and bool(jobs["is_sample"].all()) else ("real" if not jobs.empty and not bool(jobs["is_sample"].any()) else "mixed"),
    }


def quality_report(db: Session) -> dict:
    """Data-quality indicators used by the Data Sources page and the audit report."""
    jobs, extracted, skills = load_frames(db)
    total = int(len(jobs))
    with_skills = set(extracted["job_id"].tolist()) if not extracted.empty else set()
    distribution = Counter()
    for source in db.scalars(select(JobSource)).all():
        count = db.scalar(select(func.count()).select_from(JobListing).where(JobListing.source_id == source.id))
        distribution[source.source_name] = int(count or 0)
    duplicates = int(sum(db.scalars(select(JobSource.duplicates_blocked)).all()) or 0)
    sources = db.scalars(select(JobSource)).all()

    def _missing(series_name: str) -> int:
        if jobs.empty or series_name not in jobs.columns:
            return 0
        series = jobs[series_name]
        if series.dtype == object:
            return int(series.isna().sum() + (series.astype(str).str.strip() == "").sum())
        return int(series.isna().sum())

    missing_descriptions = _missing("description") if "description" in jobs.columns else 0
    # load_frames does not include description; compute directly from the database
    missing_descriptions = int(db.scalar(select(func.count()).select_from(JobListing).where(
        (JobListing.description.is_(None)) | (func.length(func.trim(JobListing.description)) == 0)
    )) or 0)
    missing_role = int(db.scalar(select(func.count()).select_from(JobListing).where(
        (JobListing.role.is_(None)) | (func.length(func.trim(JobListing.role)) == 0)
    )) or 0)
    missing_experience = int(db.scalar(select(func.count()).select_from(JobListing).where(
        (JobListing.experience_level.is_(None)) | (func.length(func.trim(JobListing.experience_level)) == 0)
    )) or 0)

    sample_listings = int(jobs[jobs["is_sample"]].shape[0]) if not jobs.empty else 0
    real_listings = int((~jobs["is_sample"].astype(bool)).sum()) if not jobs.empty else 0
    synthetic_share_pct = round(sample_listings / total * 100, 1) if total else 0.0

    # role sample sufficiency
    role_counts: dict[str, int] = {}
    if not jobs.empty:
        for role, group in jobs.dropna(subset=["role"]).groupby("role"):
            role_counts[str(role)] = int(group["id"].nunique())
    min_role_sample = 5
    insufficient_roles = [
        {"role": role, "listing_count": count, "threshold": min_role_sample}
        for role, count in sorted(role_counts.items()) if count < min_role_sample
    ]

    distinct_periods = int(jobs["period"].nunique()) if not jobs.empty and "period" in jobs.columns else 0
    historical_data_available = bool(distinct_periods >= 2)

    last_update = max((s.last_imported_at for s in sources if s.last_imported_at), default=None)
    latest = jobs["posted_at"].max().date().isoformat() if not jobs.empty else None
    earliest = jobs["posted_at"].min().date().isoformat() if not jobs.empty else None
    days_since_latest = None
    if not jobs.empty:
        try:
            days_since_latest = (date.today() - jobs["posted_at"].max().date()).days
        except Exception:
            days_since_latest = None

    total_sample_sufficient = bool(total >= 30)

    return {
        "total_listings": total,
        "duplicates_blocked": duplicates,
        "missing_descriptions": missing_descriptions,
        "missing_posted_dates": int(jobs["posted_at"].isna().sum()) if not jobs.empty else 0,
        "missing_location": int(jobs["location"].isna().sum()) if not jobs.empty else 0,
        "missing_source_url": int(jobs["source_url"].isna().sum()) if not jobs.empty else 0,
        "missing_role": missing_role,
        "missing_roles": missing_role,
        "missing_experience_level": missing_experience,
        "missing_experience_levels": missing_experience,
        "listings_without_skills": total - len(with_skills),
        "average_skills_per_listing": round(len(extracted) / total, 2) if total else 0.0,
        "average_confidence": round(float(extracted["confidence"].mean()), 3) if not extracted.empty else 0.0,
        "source_distribution": [{"name": k, "count": v} for k, v in distribution.items()],
        "skill_coverage_pct": round(len(with_skills) / total * 100, 1) if total else 0.0,
        "sample_listings": sample_listings,
        "real_listings": real_listings,
        "synthetic_data": bool(sample_listings > 0),
        "has_synthetic_data": bool(sample_listings > 0),
        "synthetic_share_pct": synthetic_share_pct,
        "data_kind": "sample" if not jobs.empty and bool(jobs["is_sample"].all()) else ("real" if not jobs.empty and not bool(jobs["is_sample"].any()) else "mixed"),
        "freshness": {
            "latest_listing": latest,
            "earliest_listing": earliest,
            "last_updated": last_update.isoformat() if isinstance(last_update, datetime) else last_update,
            "days_since_latest_listing": days_since_latest,
        },
        "latest_listing": latest,
        "earliest_listing": earliest,
        "last_update": last_update.isoformat() if isinstance(last_update, datetime) else last_update,
        "days_since_latest_listing": days_since_latest,
        "historical_data_available": historical_data_available,
        "has_historical_data": historical_data_available,
        "distinct_periods": distinct_periods,
        "months_covered": distinct_periods,
        "insufficient_sample_sizes": len(insufficient_roles),
        "insufficient_sample_roles": insufficient_roles,
        "roles_with_insufficient_sample": insufficient_roles,
        "small_sample_roles": insufficient_roles,
        "min_role_sample_threshold": min_role_sample,
        "min_recommended_sample_size": 30,
        "total_sample_sufficient": total_sample_sufficient,
        "roles_analysed": int(jobs["role"].nunique()) if not jobs.empty else 0,
        "role_counts": role_counts,
        "method": "Computed from stored listings and sources; no values are hard-coded.",
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }
