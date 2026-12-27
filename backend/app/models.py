"""Normalised relational schema for SkillCurrent."""
from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now(), nullable=False
    )


class User(Base, TimestampMixin):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    token_version: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    email_verified: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    role: Mapped[str] = mapped_column(String(20), default="student", nullable=False)
    experience_level: Mapped[str] = mapped_column(String(20), default="entry", nullable=False)
    education: Mapped[str | None] = mapped_column(String(200))
    preferred_role: Mapped[str | None] = mapped_column(String(120))
    preferred_location: Mapped[str | None] = mapped_column(String(120))
    career_goals: Mapped[str | None] = mapped_column(Text)

    skills: Mapped[list["UserSkill"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    targets: Mapped[list["CareerTarget"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    plans: Mapped[list["LearningPlan"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    refresh_tokens: Mapped[list["RefreshToken"]] = relationship(back_populates="user", cascade="all, delete-orphan")


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_reason: Mapped[str | None] = mapped_column(String(32), nullable=True)
    replaced_by_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    user: Mapped[User] = relationship(back_populates="refresh_tokens")


class JobSource(Base, TimestampMixin):
    __tablename__ = "job_sources"

    id: Mapped[int] = mapped_column(primary_key=True)
    source_name: Mapped[str] = mapped_column(String(160), unique=True, nullable=False)
    source_type: Mapped[str] = mapped_column(String(40), default="manual", nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="ready", nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    data_kind: Mapped[str] = mapped_column(String(20), default="sample", nullable=False)
    adapter: Mapped[str | None] = mapped_column(String(40))
    endpoint_url: Mapped[str | None] = mapped_column(String(500))
    config_json: Mapped[str | None] = mapped_column(Text)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    last_imported_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_error: Mapped[str | None] = mapped_column(Text)
    duplicates_blocked: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    listings: Mapped[list["JobListing"]] = relationship(back_populates="source")


class JobListing(Base, TimestampMixin):
    __tablename__ = "job_listings"
    __table_args__ = (
        UniqueConstraint("source_id", "external_id", name="uq_job_source_external"),
        Index("ix_job_posted_at", "posted_at"),
        Index("ix_job_title", "title"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    source_id: Mapped[int] = mapped_column(ForeignKey("job_sources.id", ondelete="CASCADE"), nullable=False)
    external_id: Mapped[str] = mapped_column(String(160), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    role: Mapped[str | None] = mapped_column(String(120), index=True)
    company: Mapped[str | None] = mapped_column(String(160))
    location: Mapped[str | None] = mapped_column(String(120), index=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    experience_level: Mapped[str | None] = mapped_column(String(20), index=True)
    employment_type: Mapped[str | None] = mapped_column(String(40))
    posted_at: Mapped[date | None] = mapped_column(Date)
    source_url: Mapped[str | None] = mapped_column(String(500))
    collected_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    extra_metadata: Mapped[str | None] = mapped_column(Text)
    is_sample: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    extraction_done: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    content_hash: Mapped[str] = mapped_column(String(64), index=True, nullable=False)

    source: Mapped[JobSource] = relationship(back_populates="listings")
    extracted: Mapped[list["ExtractedSkill"]] = relationship(
        back_populates="job", cascade="all, delete-orphan"
    )


class Skill(Base, TimestampMixin):
    __tablename__ = "skills"

    id: Mapped[int] = mapped_column(primary_key=True)
    canonical_name: Mapped[str] = mapped_column(String(120), unique=True, index=True, nullable=False)
    category: Mapped[str] = mapped_column(String(60), index=True, nullable=False)
    difficulty: Mapped[int] = mapped_column(Integer, default=2, nullable=False)  # 1 low, 2 medium, 3 high

    aliases: Mapped[list["SkillAlias"]] = relationship(back_populates="skill", cascade="all, delete-orphan")


class SkillAlias(Base):
    __tablename__ = "skill_aliases"

    id: Mapped[int] = mapped_column(primary_key=True)
    skill_id: Mapped[int] = mapped_column(ForeignKey("skills.id", ondelete="CASCADE"), index=True, nullable=False)
    alias: Mapped[str] = mapped_column(String(120), unique=True, index=True, nullable=False)

    skill: Mapped[Skill] = relationship(back_populates="aliases")


class ExtractedSkill(Base):
    __tablename__ = "extracted_skills"
    __table_args__ = (UniqueConstraint("job_id", "skill_id", name="uq_extracted_job_skill"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    job_id: Mapped[int] = mapped_column(ForeignKey("job_listings.id", ondelete="CASCADE"), index=True, nullable=False)
    skill_id: Mapped[int] = mapped_column(ForeignKey("skills.id", ondelete="CASCADE"), index=True, nullable=False)
    original_phrase: Mapped[str] = mapped_column(String(160), nullable=False)
    confidence: Mapped[float] = mapped_column(Float, default=0.9, nullable=False)
    method: Mapped[str] = mapped_column(String(40), default="dictionary", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    job: Mapped[JobListing] = relationship(back_populates="extracted")
    skill: Mapped[Skill] = relationship()


class SkillDemandSnapshot(Base):
    __tablename__ = "skill_demand_snapshots"
    __table_args__ = (
        UniqueConstraint("skill_id", "period", name="uq_snapshot_skill_period"),
        Index("ix_snapshot_period", "period"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    skill_id: Mapped[int] = mapped_column(ForeignKey("skills.id", ondelete="CASCADE"), nullable=False)
    period: Mapped[str] = mapped_column(String(7), nullable=False)  # YYYY-MM
    count: Mapped[int] = mapped_column(Integer, nullable=False)
    sample_size: Mapped[int] = mapped_column(Integer, nullable=False)
    demand_percentage: Mapped[float] = mapped_column(Float, nullable=False)
    computed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class SkillRelationship(Base):
    __tablename__ = "skill_relationships"
    __table_args__ = (UniqueConstraint("skill_a_id", "skill_b_id", name="uq_relationship_pair"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    skill_a_id: Mapped[int] = mapped_column(ForeignKey("skills.id", ondelete="CASCADE"), index=True, nullable=False)
    skill_b_id: Mapped[int] = mapped_column(ForeignKey("skills.id", ondelete="CASCADE"), index=True, nullable=False)
    co_occurrence_count: Mapped[int] = mapped_column(Integer, nullable=False)
    strength: Mapped[float] = mapped_column(Float, nullable=False)  # Jaccard index
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class UserSkill(Base, TimestampMixin):
    __tablename__ = "user_skills"
    __table_args__ = (UniqueConstraint("user_id", "skill_id", name="uq_user_skill"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    skill_id: Mapped[int] = mapped_column(ForeignKey("skills.id", ondelete="CASCADE"), nullable=False)
    proficiency: Mapped[str] = mapped_column(String(20), default="beginner", nullable=False)

    user: Mapped[User] = relationship(back_populates="skills")
    skill: Mapped[Skill] = relationship()


class CareerTarget(Base, TimestampMixin):
    __tablename__ = "career_targets"
    __table_args__ = (UniqueConstraint("user_id", "role_name", name="uq_user_role_target"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    role_name: Mapped[str] = mapped_column(String(120), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text)
    last_coverage: Mapped[float | None] = mapped_column(Float)
    last_analyzed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    user: Mapped[User] = relationship(back_populates="targets")
    gaps: Mapped[list["CareerGapResult"]] = relationship(back_populates="target", cascade="all, delete-orphan")
    plans: Mapped[list["LearningPlan"]] = relationship(back_populates="target")


class RoleSkillRequirement(Base):
    __tablename__ = "role_skill_requirements"
    __table_args__ = (UniqueConstraint("role_name", "skill_id", name="uq_role_skill"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    role_name: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    skill_id: Mapped[int] = mapped_column(ForeignKey("skills.id", ondelete="CASCADE"), nullable=False)
    listing_count: Mapped[int] = mapped_column(Integer, nullable=False)
    role_sample_size: Mapped[int] = mapped_column(Integer, nullable=False)
    frequency: Mapped[float] = mapped_column(Float, nullable=False)  # percentage 0-100
    computed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class CareerGapResult(Base):
    __tablename__ = "career_gap_results"
    __table_args__ = (UniqueConstraint("target_id", "skill_id", name="uq_gap_target_skill"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    target_id: Mapped[int] = mapped_column(ForeignKey("career_targets.id", ondelete="CASCADE"), index=True, nullable=False)
    skill_id: Mapped[int] = mapped_column(ForeignKey("skills.id", ondelete="CASCADE"), nullable=False)
    gap_level: Mapped[str] = mapped_column(String(20), nullable=False)  # possessed / insufficient / missing
    priority: Mapped[str | None] = mapped_column(String(20))  # high / medium / low
    requirement_frequency: Mapped[float] = mapped_column(Float, nullable=False)
    priority_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    explanation: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)

    target: Mapped[CareerTarget] = relationship(back_populates="gaps")
    skill: Mapped[Skill] = relationship()


class LearningPlan(Base, TimestampMixin):
    __tablename__ = "learning_plans"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    target_id: Mapped[int | None] = mapped_column(ForeignKey("career_targets.id", ondelete="SET NULL"))
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    role_name: Mapped[str | None] = mapped_column(String(120))
    status: Mapped[str] = mapped_column(String(20), default="active", nullable=False)
    target_date: Mapped[date | None] = mapped_column(Date)
    notes: Mapped[str | None] = mapped_column(Text)

    user: Mapped[User] = relationship(back_populates="plans")
    target: Mapped[CareerTarget | None] = relationship(back_populates="plans")
    items: Mapped[list["LearningPlanItem"]] = relationship(
        back_populates="plan", cascade="all, delete-orphan"
    )


class LearningPlanItem(Base, TimestampMixin):
    __tablename__ = "learning_plan_items"
    __table_args__ = (UniqueConstraint("plan_id", "skill_id", name="uq_plan_skill"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    plan_id: Mapped[int] = mapped_column(ForeignKey("learning_plans.id", ondelete="CASCADE"), index=True, nullable=False)
    skill_id: Mapped[int] = mapped_column(ForeignKey("skills.id", ondelete="CASCADE"), nullable=False)
    priority: Mapped[str] = mapped_column(String(20), default="medium", nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="todo", nullable=False)
    stage: Mapped[str | None] = mapped_column(String(20))
    roadmap_order: Mapped[int | None] = mapped_column(Integer)
    target_date: Mapped[date | None] = mapped_column(Date)
    estimated_hours: Mapped[int | None] = mapped_column(Integer)
    prerequisites: Mapped[str | None] = mapped_column(Text)
    resources: Mapped[str | None] = mapped_column(Text)
    milestones: Mapped[str | None] = mapped_column(Text)
    project: Mapped[str | None] = mapped_column(Text)
    notes: Mapped[str | None] = mapped_column(Text)

    plan: Mapped[LearningPlan] = relationship(back_populates="items")
    skill: Mapped[Skill] = relationship()


class IngestionRun(Base, TimestampMixin):
    __tablename__ = "ingestion_runs"

    id: Mapped[int] = mapped_column(primary_key=True)
    source_id: Mapped[int] = mapped_column(ForeignKey("job_sources.id", ondelete="CASCADE"), index=True, nullable=False)
    adapter: Mapped[str] = mapped_column(String(40), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="running", nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    imported: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    skipped_duplicates: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    rejected: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    skills_extracted: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    error: Mapped[str | None] = mapped_column(Text)
    details: Mapped[str | None] = mapped_column(Text)


class Internship(Base, TimestampMixin):
    __tablename__ = "internships"
    __table_args__ = (
        UniqueConstraint("source_id", "external_id", name="uq_internship_source_external"),
        Index("ix_internship_status", "status"),
        Index("ix_internship_category", "category"),
        Index("ix_internship_deadline", "deadline"),
        Index("ix_internship_work_mode", "work_mode"),
        Index("ix_internship_posted_at", "posted_at"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    source_id: Mapped[int] = mapped_column(ForeignKey("job_sources.id", ondelete="CASCADE"), nullable=False)
    external_id: Mapped[str] = mapped_column(String(200), nullable=False)
    source_name: Mapped[str] = mapped_column(String(160), nullable=False)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    company: Mapped[str | None] = mapped_column(String(160))
    company_logo: Mapped[str | None] = mapped_column(String(500))
    category: Mapped[str] = mapped_column(String(80), default="Other", nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    skills_json: Mapped[str | None] = mapped_column(Text)
    eligibility: Mapped[str | None] = mapped_column(String(240))
    is_paid: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    stipend_text: Mapped[str | None] = mapped_column(String(160))
    stipend_min: Mapped[float | None] = mapped_column(Float, nullable=True)
    stipend_max: Mapped[float | None] = mapped_column(Float, nullable=True)
    stipend_currency: Mapped[str | None] = mapped_column(String(12))
    duration: Mapped[str | None] = mapped_column(String(120))
    start_date: Mapped[str | None] = mapped_column(String(80))
    deadline: Mapped[date | None] = mapped_column(Date, nullable=True)
    posted_at: Mapped[date | None] = mapped_column(Date, nullable=True)
    work_mode: Mapped[str] = mapped_column(String(20), default="unknown", nullable=False)
    location: Mapped[str | None] = mapped_column(String(200))
    application_url: Mapped[str] = mapped_column(String(600), nullable=False)
    first_discovered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    last_verified_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="active", nullable=False)
    is_sample: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    content_hash: Mapped[str] = mapped_column(String(64), index=True, nullable=False)

    source: Mapped[JobSource] = relationship()
    saved_entries: Mapped[list["SavedInternship"]] = relationship(
        back_populates="internship", cascade="all, delete-orphan"
    )


class SavedInternship(Base, TimestampMixin):
    __tablename__ = "saved_internships"
    __table_args__ = (UniqueConstraint("user_id", "internship_id", name="uq_saved_user_internship"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    internship_id: Mapped[int] = mapped_column(ForeignKey("internships.id", ondelete="CASCADE"), index=True, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="saved", nullable=False)
    notes: Mapped[str | None] = mapped_column(Text)
    applied_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    internship: Mapped[Internship] = relationship(back_populates="saved_entries")


class SavedJob(Base, TimestampMixin):
    __tablename__ = "saved_jobs"
    __table_args__ = (UniqueConstraint("user_id", "job_id", name="uq_saved_user_job"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    job_id: Mapped[int] = mapped_column(ForeignKey("job_listings.id", ondelete="CASCADE"), index=True, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="saved", nullable=False)
    notes: Mapped[str | None] = mapped_column(Text)
    applied_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    job: Mapped[JobListing] = relationship()


class WeeklyGoal(Base, TimestampMixin):
    __tablename__ = "weekly_goals"
    __table_args__ = (UniqueConstraint("user_id", "week_start", name="uq_user_week_goal"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    week_start: Mapped[date] = mapped_column(Date, nullable=False)
    target_actions: Mapped[int] = mapped_column(Integer, default=3, nullable=False)
    focus_note: Mapped[str | None] = mapped_column(String(280))


class SkillProgressEvent(Base):
    __tablename__ = "skill_progress_events"
    __table_args__ = (Index("ix_progress_user_created", "user_id", "created_at"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    skill_id: Mapped[int | None] = mapped_column(ForeignKey("skills.id", ondelete="SET NULL"), nullable=True)
    skill_name: Mapped[str] = mapped_column(String(120), nullable=False)
    event_type: Mapped[str] = mapped_column(String(40), nullable=False)
    detail: Mapped[str | None] = mapped_column(String(280))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)
