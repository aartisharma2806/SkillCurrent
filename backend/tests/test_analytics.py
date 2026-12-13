"""Demand analytics, data quality and sample-data checks."""
from __future__ import annotations

from datetime import date

from sqlalchemy import func, select

from app.analytics import engine
from app.database import SessionLocal
from app.models import JobListing, RoleSkillRequirement, SkillDemandSnapshot
from app.nlp.sample_data import generate_sample_jobs


def test_sample_generator_is_deterministic_and_clean():
    first = generate_sample_jobs(months=3, per_month=5)
    second = generate_sample_jobs(months=3, per_month=5)
    assert [j.external_id for j in first] == [j.external_id for j in second]
    assert all(j.description and j.title and j.posted_at for j in first)
    assert all(isinstance(j.posted_at, date) for j in first)
    assert all(j.posted_at <= date.today() for j in first)


def test_snapshots_cover_every_period():
    db = SessionLocal()
    try:
        snaps = db.scalars(select(SkillDemandSnapshot)).all()
        assert snaps
        for snap in snaps:
            assert snap.sample_size > 0
            assert snap.count <= snap.sample_size
            assert abs(snap.demand_percentage - round(snap.count / snap.sample_size * 100, 2)) < 0.01
    finally:
        db.close()


def test_demand_percentage_and_trend_consistency():
    db = SessionLocal()
    try:
        demand = engine.demand_rows(db, {}, limit=20)
        assert demand["sample_size"] > 0
        for row in demand["items"]:
            assert 0 <= row["demand_percentage"] <= 100
            assert row["count"] <= demand["sample_size"]

        top = demand["items"][0]
        trend = engine.skill_trend(db, top["skill_id"])
        assert trend
        assert sum(point["count"] for point in trend) == top["count"]

        role = db.scalar(select(JobListing.role).where(JobListing.role.is_not(None)).limit(1))
        filtered = engine.demand_rows(db, {"role": role}, limit=5)
        assert filtered["sample_size"] <= demand["sample_size"]
    finally:
        db.close()


def test_role_requirements_respect_thresholds():
    db = SessionLocal()
    try:
        rows = db.scalars(select(RoleSkillRequirement)).all()
        assert rows
        for row in rows:
            assert 0 < row.frequency <= 100
            assert row.listing_count <= row.role_sample_size
            assert abs(row.frequency - row.listing_count / row.role_sample_size * 100) < 0.05
    finally:
        db.close()


def test_emerging_windows_and_threshold():
    db = SessionLocal()
    try:
        result = engine.emerging_skills(db, recent_days=90, min_sample=5)
        assert result["window_recent"]["sample"] > 0
        for item in result["items"]:
            assert item["recent_sample"] >= 5
            assert item["status"] in {"emerging", "declining", "new", "stable"}
            assert item["explanation"]
    finally:
        db.close()


def test_relationship_strength_is_jaccard():
    db = SessionLocal()
    try:
        view = engine.graph_view(db, min_strength=0.2, limit_nodes=20)
        counts = {node["id"]: node["listing_count"] for node in view["nodes"]}
        for edge in view["edges"]:
            a, b = edge["source"], edge["target"]
            union = counts[a] + counts[b] - edge["co_occurrence"]
            assert abs(edge["strength"] - edge["co_occurrence"] / union) < 0.001
            assert 0 <= edge["strength"] <= 1
    finally:
        db.close()


def test_quality_report_fields():
    db = SessionLocal()
    try:
        report = engine.quality_report(db)
        assert report["total_listings"] > 0
        assert report["skill_coverage_pct"] > 90
        assert 0 < report["average_confidence"] <= 1
        assert report["source_distribution"]
        assert report["duplicates_blocked"] >= 0
    finally:
        db.close()


def test_dataset_summary_matches_database():
    db = SessionLocal()
    try:
        summary = engine.dataset_summary(db)
        actual = db.scalar(select(func.count()).select_from(JobListing))
        assert summary["total_listings"] == actual
        assert summary["data_kind"] in {"sample", "mixed"}
    finally:
        db.close()
