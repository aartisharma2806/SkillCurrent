"""Pydantic request/response schemas."""
from __future__ import annotations

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field

PROFICIENCIES = ("beginner", "intermediate", "advanced", "expert")
EXPERIENCE_LEVELS = ("intern", "entry", "mid", "senior", "lead")
PLAN_STATUSES = ("active", "completed", "archived")
ITEM_STATUSES = ("todo", "in_progress", "completed")
PRIORITIES = ("high", "medium", "low")


# ---------- auth ----------
class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    experience_level: str = "entry"
    preferred_role: str | None = None
    preferred_location: str | None = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    email: EmailStr
    role: str
    experience_level: str
    education: str | None = None
    preferred_role: str | None = None
    preferred_location: str | None = None
    career_goals: str | None = None
    email_verified: bool = True
    created_at: datetime


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
    requires_otp: bool = False
    otp_sent: bool = False


class AuthConfigOut(BaseModel):
    otp_enabled: bool
    otp_required: bool
    provider: str | None = None
    supabase_url: str | None = None
    supabase_publishable_key: str | None = None


class SupabaseSessionRequest(BaseModel):
    access_token: str = Field(min_length=16, max_length=4096)
    name: str | None = Field(default=None, max_length=120)
    experience_level: str | None = None
    preferred_role: str | None = None
    preferred_location: str | None = None


class OtpSendRequest(BaseModel):
    email: EmailStr


class OtpVerifyRequest(BaseModel):
    email: EmailStr
    token: str = Field(min_length=4, max_length=12)


class ProfileUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    experience_level: str | None = None
    education: str | None = Field(default=None, max_length=200)
    preferred_role: str | None = Field(default=None, max_length=120)
    preferred_location: str | None = Field(default=None, max_length=120)
    career_goals: str | None = Field(default=None, max_length=2000)


class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


# ---------- skills ----------
class SkillOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    canonical_name: str
    category: str
    difficulty: int
    aliases: list[str] = []


class SkillRef(BaseModel):
    id: int
    canonical_name: str
    category: str


class UserSkillIn(BaseModel):
    skill_id: int
    proficiency: str = "beginner"


class UserSkillOut(BaseModel):
    id: int
    skill_id: int
    skill_name: str
    category: str
    proficiency: str


# ---------- jobs ----------
class JobOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    role: str | None
    company: str | None
    location: str | None
    experience_level: str | None
    employment_type: str | None
    posted_at: date | None
    collected_at: datetime | None = None
    source_url: str | None
    is_sample: bool
    source_name: str | None = None
    extraction_done: bool = False
    skills: list[str] = []


class JobDetailOut(JobOut):
    description: str
    extracted: list[dict] = []


class JobListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[JobOut]


class ImportSummary(BaseModel):
    imported: int
    skipped_duplicates: int
    rejected: int
    rejected_reasons: list[str]
    source: str
    extraction_engine: str
    skills_extracted: int


# ---------- analytics ----------
class DemandRow(BaseModel):
    skill_id: int
    skill_name: str
    category: str
    count: int
    demand_percentage: float
    previous_percentage: float | None = None
    change_pp: float | None = None
    change_percentage: float | None = None


class DemandResponse(BaseModel):
    sample_size: int
    date_range: dict
    sources: list[str]
    computed_from: str
    items: list[DemandRow]
    limitations: str


class TrendPoint(BaseModel):
    period: str
    demand_percentage: float
    count: int
    sample_size: int


class TrendResponse(BaseModel):
    skill_id: int
    skill_name: str
    points: list[TrendPoint]
    limitations: str


class EmergingSkill(BaseModel):
    skill_id: int
    skill_name: str
    category: str
    recent_percentage: float
    previous_percentage: float
    change_pp: float
    growth_pct: float | None
    recent_sample: int
    previous_sample: int
    status: str  # emerging / new / declining / stable
    explanation: str


class EmergingResponse(BaseModel):
    window_recent: dict
    window_previous: dict
    min_sample_threshold: int
    items: list[EmergingSkill]
    limitations: str


class RelationshipNode(BaseModel):
    id: int
    label: str
    category: str
    listing_count: int


class RelationshipEdge(BaseModel):
    source: int
    target: int
    co_occurrence: int
    strength: float


class GraphResponse(BaseModel):
    nodes: list[RelationshipNode]
    edges: list[RelationshipEdge]
    sample_size: int
    method: str


class RelatedSkill(BaseModel):
    skill_id: int
    skill_name: str
    category: str
    co_occurrence: int
    strength: float
    confidence_pct: float
    lift: float


# ---------- career ----------
class CareerTargetIn(BaseModel):
    role_name: str = Field(min_length=2, max_length=120)
    notes: str | None = None


class CareerTargetOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    role_name: str
    notes: str | None
    last_coverage: float | None
    last_analyzed_at: datetime | None
    created_at: datetime


class GapItem(BaseModel):
    skill_id: int
    skill_name: str
    category: str
    gap_level: str
    priority: str | None
    tier: str = "optional"
    requirement_frequency: float
    priority_score: float
    explanation: str
    proficiency: str | None = None
    demand_percentage: float = 0.0
    listing_count: int = 0
    related_to_owned: list[str] = []
    priority_components: dict = {}


class GapAnalysisOut(BaseModel):
    target_id: int
    role_name: str
    role_sample_size: int
    coverage_score: float
    data_profile: dict = {}
    coverage_breakdown: dict
    possessed: list[GapItem]
    insufficient: list[GapItem]
    missing: list[GapItem]
    priorities: dict[str, list[GapItem]]
    methodology: str
    limitations: str


class RoleOut(BaseModel):
    role_name: str
    listing_count: int
    top_skills: list[dict]
    experience_levels: list[dict]


class RoleComparisonOut(BaseModel):
    roles: list[dict]
    shared_skills: list[dict]
    unique_skills: dict[str, list[dict]]
    methodology: str


# ---------- plans ----------
class RoadmapGenerateRequest(BaseModel):
    target_id: int
    title: str | None = None
    include_completed: bool = False


class PlanCreate(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    target_id: int | None = None
    role_name: str | None = None
    target_date: date | None = None
    notes: str | None = None


class PlanItemIn(BaseModel):
    skill_id: int
    priority: str = "medium"
    status: str = "todo"
    stage: str | None = None
    roadmap_order: int | None = None
    target_date: date | None = None
    estimated_hours: int | None = None
    prerequisites: list[str] = []
    resources: list[dict] = []
    milestones: list[str] = []
    project: str | None = None
    notes: str | None = None


class PlanItemUpdate(BaseModel):
    priority: str | None = None
    status: str | None = None
    stage: str | None = None
    roadmap_order: int | None = None
    target_date: date | None = None
    estimated_hours: int | None = None
    prerequisites: list[str] | None = None
    resources: list[dict] | None = None
    milestones: list[str] | None = None
    project: str | None = None
    notes: str | None = None


class PlanItemOut(BaseModel):
    id: int
    skill_id: int
    skill_name: str
    category: str
    priority: str
    status: str
    stage: str | None = None
    roadmap_order: int | None = None
    target_date: date | None
    estimated_hours: int | None = None
    prerequisites: list[str] = []
    resources: list[dict] = []
    milestones: list[str] = []
    project: str | None = None
    notes: str | None


class PlanOut(BaseModel):
    id: int
    title: str
    role_name: str | None
    target_id: int | None
    status: str
    target_date: date | None
    notes: str | None
    created_at: datetime
    progress_pct: float
    items: list[PlanItemOut]


class PlanUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=160)
    status: str | None = None
    target_date: date | None = None
    notes: str | None = None


# ---------- data sources ----------
class SourceOut(BaseModel):
    id: int
    source_name: str
    source_type: str
    status: str
    data_kind: str
    description: str | None
    adapter: str | None = None
    endpoint_url: str | None = None
    enabled: bool = True
    record_count: int
    last_imported_at: datetime | None
    posted_range: dict
    quality: dict


class SourceCreate(BaseModel):
    source_name: str = Field(min_length=2, max_length=160)
    adapter: str = Field(min_length=2, max_length=40)
    source_type: str = "api"
    data_kind: str = "real"
    description: str | None = None
    endpoint_url: str | None = None
    config: dict | None = None


class SourceUpdate(BaseModel):
    description: str | None = None
    adapter: str | None = None
    endpoint_url: str | None = None
    config: dict | None = None
    enabled: bool | None = None


class IngestionRunOut(BaseModel):
    id: int
    source_id: int
    adapter: str
    status: str
    started_at: datetime
    finished_at: datetime | None
    imported: int
    skipped_duplicates: int
    rejected: int
    skills_extracted: int
    error: str | None
    details: str | None


class QualityOut(BaseModel):
    total_listings: int
    duplicates_blocked: int
    missing_descriptions: int
    missing_posted_dates: int
    missing_location: int
    missing_source_url: int
    listings_without_skills: int
    average_skills_per_listing: float
    average_confidence: float
    source_distribution: list[dict]
    skill_coverage_pct: float


# ---------- internships & tracking ----------
APPLICATION_STATUSES = ("saved", "planning", "applied", "interviewing", "rejected", "accepted")
WORK_MODES = ("remote", "hybrid", "on-site", "unknown")


class InternshipOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    company: str | None = None
    company_logo: str | None = None
    category: str
    skills: list[str] = []
    eligibility: str | None = None
    is_paid: bool | None = None
    stipend_text: str | None = None
    stipend_min: float | None = None
    stipend_max: float | None = None
    stipend_currency: str | None = None
    duration: str | None = None
    start_date: str | None = None
    deadline: date | None = None
    posted_at: date | None = None
    work_mode: str = "unknown"
    location: str | None = None
    application_url: str
    source_name: str
    first_discovered_at: datetime
    last_verified_at: datetime
    status: str = "active"
    is_sample: bool = False
    saved_status: str | None = None
    saved_notes: str | None = None
    applied_at: datetime | None = None
    matched_skills: list[str] = []
    match_reason: str | None = None


class InternshipDetailOut(InternshipOut):
    description: str


class InternshipListResponse(BaseModel):
    total: int
    page: int
    page_size: int
    items: list[InternshipOut]


class TrackingUpdate(BaseModel):
    status: str | None = None
    notes: str | None = Field(default=None, max_length=2000)


class WeeklyGoalIn(BaseModel):
    target_actions: int = Field(ge=1, le=25)
    focus_note: str | None = Field(default=None, max_length=280)
