export type User = {
  id: number
  name: string
  email: string
  role: string
  experience_level: string
  education?: string | null
  preferred_role?: string | null
  preferred_location?: string | null
  career_goals?: string | null
  email_verified?: boolean
  created_at: string
}

export type AuthConfig = {
  otp_enabled: boolean
  otp_required: boolean
  provider: string | null
  supabase_url?: string | null
  supabase_publishable_key?: string | null
}

export type TokenResponse = {
  access_token: string
  token_type?: string
  user: User
  requires_otp?: boolean
  otp_sent?: boolean
}

export type UserSkill = {
  id: number
  skill_id: number
  skill_name: string
  category: string
  proficiency: string
}

export type SkillCatalogueItem = {
  id: number
  canonical_name: string
  category: string
  difficulty: number
  aliases: string[]
  listing_count: number
}

export type JobSkill = {
  skill_id: number
  skill_name: string
  category: string
  original_phrase: string
  confidence: number
  method: string
}

export type Job = {
  id: number
  title: string
  role: string | null
  company: string | null
  location: string | null
  experience_level: string | null
  employment_type: string | null
  posted_at: string | null
  collected_at: string | null
  source_url: string | null
  is_sample: boolean
  source_name: string | null
  extraction_done: boolean
  skills: string[]
}

export type JobDetail = Job & { description: string; extracted: JobSkill[] }

export type DemandRow = {
  skill_id: number
  skill_name: string
  category: string
  count: number
  demand_percentage: number
  previous_percentage: number | null
  change_pp: number | null
  change_percentage: number | null
}

export type DemandResponse = {
  sample_size: number
  previous_sample: number
  comparison_basis: string
  date_range: { from: string | null; to: string | null }
  items: DemandRow[]
  categories: { name: string; count: number }[]
  roles: { name: string; count: number }[]
  locations: { name: string; count: number }[]
  experience_levels: { name: string; count: number }[]
  monthly: { period: string; listings: number; skills: number }[]
  limitations: string
}

export type Overview = {
  summary: {
    total_listings: number
    unique_skills: number
    taxonomy_skills: number
    roles_analysed: number
    sources: number
    latest_listing: string | null
    earliest_listing: string | null
    last_update: string | null
    sample_listings: number
    real_listings: number
    avg_skills_per_listing: number
    data_kind: string
    active_internships?: number
    internship_sources?: number
    internship_last_verified_at?: string | null
  }
  sample_size: number
  date_range: { from: string | null; to: string | null }
  top_skills: DemandRow[]
  breakdown: {
    categories: { name: string; count: number }[]
    roles: { name: string; count: number }[]
    locations: { name: string; count: number }[]
    experience_levels: { name: string; count: number }[]
    monthly: { period: string; listings: number; skills: number }[]
  }
  top_series: { skill_id: number; skill_name: string; points: TrendPoint[] }[]
  emerging_highlights: EmergingSkill[]
  limitations: string
}

export type PublicStats = {
  summary: Overview['summary']
  internships?: {
    active_internships: number
    internship_sources: number
    last_verified_at: string | null
  }
  top_skills: { skill_name: string; demand_percentage: number; count: number }[]
  emerging: { skill_name: string; change_pp: number; status: string }[]
  categories: { name: string; count: number }[]
  roles_sample: { name: string; count: number }[]
  limitations: string
}

export type TrendPoint = {
  period: string
  demand_percentage: number
  count: number
  sample_size: number
}

export type EmergingSkill = {
  skill_id: number
  skill_name: string
  category: string
  recent_percentage: number
  previous_percentage: number
  change_pp: number
  growth_pct: number | null
  recent_sample: number
  previous_sample: number
  recent_count: number
  previous_count: number
  status: 'emerging' | 'new' | 'declining' | 'stable'
  explanation: string
}

export type EmergingResponse = {
  items: EmergingSkill[]
  window_recent: { start: string; end: string; sample: number }
  window_previous: { start: string; end: string; sample: number }
  min_sample_threshold: number
  limitations: string
}

export type GraphNode = { id: number; label: string; category: string; listing_count: number }
export type GraphEdge = { source: number; target: number; co_occurrence: number; strength: number }
export type GraphResponse = { nodes: GraphNode[]; edges: GraphEdge[]; sample_size: number; method: string }

export type GraphMetrics = {
  nodes: number
  edges: number
  density: number
  communities: string[][]
  top_bridges: { skill: string; centrality: number }[]
}

export type RelatedSkill = {
  skill_id: number
  skill_name: string
  category: string
  co_occurrence: number
  strength: number
  confidence_pct: number
  lift: number
}

export type GapItem = {
  skill_id: number
  skill_name: string
  category: string
  gap_level: string
  priority: string | null
  tier?: string
  requirement_frequency: number
  priority_score: number
  explanation: string
  proficiency?: string | null
  demand_percentage: number
  listing_count: number
  related_to_owned: string[]
}

export type GapAnalysis = {
  target_id: number
  role_name: string
  role_sample_size: number
  coverage_score: number
  data_profile?: {
    sample_size: number
    sources: { source_name: string; record_count: number; data_kind: string; last_imported_at: string | null }[]
    source_names: string[]
    posted_range: { from: string | null; to: string | null }
    last_updated: string | null
    data_kind: string
  }
  coverage_breakdown: {
    requirements_considered: number
    possessed: number
    insufficient: number
    missing: number
    weighted_strength: number
    total_requirement_frequency: number
    min_requirement_frequency: number
  }
  possessed: GapItem[]
  insufficient: GapItem[]
  missing: GapItem[]
  priorities: { high: GapItem[]; medium: GapItem[]; low: GapItem[] }
  methodology: string
  limitations: string
}

export type CareerTarget = {
  id: number
  role_name: string
  notes: string | null
  last_coverage: number | null
  last_analyzed_at: string | null
  created_at: string
}

export type RoleOverview = {
  role_name: string
  listing_count: number
  sources?: string[]
  posted_range?: { from: string | null; to: string | null }
  last_updated?: string | null
  top_skills: { skill_id: number; skill_name: string; category: string; frequency: number; listing_count: number }[]
  experience_levels: { name: string; count: number }[]
}

export type PlanItem = {
  id: number
  skill_id: number
  skill_name: string
  category: string
  priority: string
  status: string
  stage?: string | null
  roadmap_order?: number | null
  target_date: string | null
  estimated_hours?: number | null
  prerequisites?: string[]
  resources?: { title: string; url: string; type: string }[]
  milestones?: string[]
  project?: string | null
  notes: string | null
}

export type Plan = {
  id: number
  title: string
  role_name: string | null
  target_id: number | null
  status: string
  target_date: string | null
  notes: string | null
  created_at: string
  progress_pct: number
  items: PlanItem[]
}

export type SourcesResponse = {
  sources: {
    id: number
    source_name: string
    source_type: string
    status: string
    data_kind: string
    description: string | null
    adapter: string | null
    endpoint_url: string | null
    enabled: boolean
    record_count: number
    last_imported_at: string | null
    duplicates_blocked: number
    posted_range: { from: string | null; to: string | null }
    quality: { missing_location: number }
  }[]
  quality: {
    total_listings: number
    duplicates_blocked: number
    missing_descriptions: number
    missing_posted_dates: number
    missing_location: number
    missing_source_url: number
    missing_role?: number
    missing_roles?: number
    missing_experience_level?: number
    missing_experience_levels?: number
    listings_without_skills: number
    average_skills_per_listing: number
    average_confidence: number
    source_distribution: { name: string; count: number }[]
    skill_coverage_pct: number
    sample_listings?: number
    real_listings?: number
    synthetic_data?: boolean
    has_synthetic_data?: boolean
    synthetic_share_pct?: number
    data_kind?: string
    latest_listing?: string | null
    earliest_listing?: string | null
    last_update?: string | null
    days_since_latest_listing?: number | null
    historical_data_available?: boolean
    has_historical_data?: boolean
    distinct_periods?: number
    months_covered?: number
    insufficient_sample_sizes?: number
    insufficient_sample_roles?: { role: string; listing_count: number; threshold: number }[]
    roles_with_insufficient_sample?: { role: string; listing_count: number; threshold: number }[]
    small_sample_roles?: { role: string; listing_count: number; threshold: number }[]
    min_role_sample_threshold?: number
    total_sample_sufficient?: boolean
    roles_analysed?: number
    freshness?: { latest_listing: string | null; earliest_listing: string | null; last_updated: string | null; days_since_latest_listing: number | null }
  }
}

export type Comparison = {
  roles: ({ role_name: string; listing_count: number; experience_levels: { name: string; count: number }[]; skills: RoleOverview['top_skills'] })[]
  shared_skills: { skill_name: string; frequencies: Record<string, number> }[]
  unique_skills: Record<string, { skill_name: string; frequency: number; listing_count: number }[]>
  methodology: string
}

export type ApplicationStatus =
  | 'saved'
  | 'planning'
  | 'applied'
  | 'interviewing'
  | 'rejected'
  | 'accepted'

export type Internship = {
  id: number
  title: string
  company: string | null
  company_logo: string | null
  category: string
  skills: string[]
  eligibility: string | null
  is_paid: boolean | null
  stipend_text: string | null
  stipend_min: number | null
  stipend_max: number | null
  stipend_currency: string | null
  duration: string | null
  start_date: string | null
  deadline: string | null
  posted_at: string | null
  work_mode: 'remote' | 'hybrid' | 'on-site' | 'unknown' | string
  location: string | null
  application_url: string
  source_name: string
  first_discovered_at: string
  last_verified_at: string
  status: 'active' | 'expired' | 'closed' | string
  is_sample: boolean
  saved_status: ApplicationStatus | null
  saved_notes: string | null
  applied_at: string | null
  matched_skills: string[]
  match_reason: string | null
}

export type InternshipDetail = Internship & {
  description: string
}

export type InternshipFilters = {
  categories: string[]
  locations: string[]
  work_modes: string[]
  eligibilities: string[]
  durations: string[]
  skills: string[]
  sources: string[]
  category_counts?: Record<string, number>
  work_mode_counts?: Record<string, number>
  source_counts?: Record<string, number>
  stipend_bounds?: { min: number | null; max: number | null }
  active_internships: number
  internship_sources: number
  last_verified_at: string | null
}

export type SavedJobItem = {
  id: number
  title: string
  company: string | null
  location: string | null
  role: string | null
  posted_at: string | null
  source_url: string | null
  source_name: string
  is_sample: boolean
  skills: string[]
  saved_status: ApplicationStatus
  saved_notes: string | null
  applied_at: string | null
}

export type EngagementSummary = {
  skills_summary: {
    total: number
    learned: number
    learning: number
    by_level: Record<string, number>
  }
  readiness: {
    target_role: string | null
    coverage_score: number | null
    last_analyzed_at: string | null
    remaining_priority_skills: {
      skill_id: number
      skill_name: string
      priority: string
      gap_level: string
      explanation: string
    }[]
  }
  roadmap_progress: {
    active_plans: number
    todo: number
    in_progress: number
    completed: number
    total_items: number
    progress_pct: number
  }
  weekly_goal: {
    week_start: string
    target_actions: number
    completed_this_week: number
    focus_note: string | null
  }
  progress_history: {
    id: number
    skill_name: string
    event_type: string
    detail: string | null
    created_at: string | null
  }[]
  matching_jobs: {
    id: number
    title: string
    company: string | null
    location: string | null
    role: string | null
    is_sample: boolean
    source_name: string
    source_url: string | null
    matched_skills: string[]
    total_skills: number
    match_reason: string
  }[]
  matching_internships: {
    id: number
    title: string
    company: string | null
    category: string
    location: string | null
    work_mode: string
    deadline: string | null
    application_url: string
    source_name: string
    matched_skills: string[]
    match_reason: string
    saved_status: ApplicationStatus | null
  }[]
  newly_discovered_internships: {
    id: number
    title: string
    company: string | null
    category: string
    location: string | null
    work_mode: string
    deadline: string | null
    first_discovered_at: string | null
    saved_status: ApplicationStatus | null
  }[]
  saved_summary: {
    saved_internships: number
    saved_jobs: number
    applied_count: number
    by_status: Record<string, number>
    upcoming_deadlines: {
      id: number
      title: string
      company: string | null
      deadline: string
      days_left: number
      saved_status: ApplicationStatus
      application_url: string
    }[]
  }
  reminders: {
    kind: string
    title: string
    body: string
    to: string
  }[]
}
