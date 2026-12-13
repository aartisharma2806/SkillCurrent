# SkillCurrent — database

SQLAlchemy 2 models create the schema on startup. PostgreSQL is the target;
SQLite is used by the test suite.

## Entity overview

```
users ──< user_skills >── skills ──< skill_aliases
  │                        │
  │                        ├──< extracted_skills >── job_listings >── job_sources
  │                        ├──< skill_demand_snapshots
  │                        ├──< skill_relationships  (skill_a_id, skill_b_id)
  │                        ├──< role_skill_requirements
  │                        └──< career_gap_results
  │
  ├──< career_targets ──< career_gap_results
  │        └──< learning_plans ──< learning_plan_items >── skills
  └──< learning_plans
```

## Tables

### `users`
Account and career profile. `password_hash` stores a scrypt hash in the form
`scrypt$<salt>$<hash>`. `role` is `student` or `admin`.

| Column | Notes |
|--------|-------|
| id | primary key |
| name, email | email is unique |
| password_hash | scrypt |
| role | student / admin |
| experience_level | intern, entry, mid, senior, lead |
| education, preferred_role, preferred_location, career_goals | optional profile text |

### `job_sources`
Where listings came from.

| Column | Notes |
|--------|-------|
| source_name | unique; e.g. "SkillCurrent Synthetic Sample" |
| source_type | sample, csv_upload, api |
| status | ready, error |
| data_kind | sample or real |
| last_imported_at, last_error | import status |
| duplicates_blocked | count of rows rejected as duplicates |

### `job_listings`
One row per job advert.

| Column | Notes |
|--------|-------|
| source_id | FK → job_sources, cascade delete |
| external_id | unique per source (`uq_job_source_external`) |
| title, role | role is mapped from the title |
| company, location, experience_level | indexed for filters |
| description | full advert text |
| posted_at | date, indexed |
| source_url | optional |
| is_sample | true for the synthetic dataset |
| extraction_done | true after skills were extracted |
| content_hash | SHA-256 of title, company and description; blocks duplicates |

### `skills`
Canonical taxonomy (about 135 rows).

| Column | Notes |
|--------|-------|
| canonical_name | unique, e.g. "React", "SQL" |
| category | Programming Language, Frontend, Cloud & DevOps, AI & ML, … |
| difficulty | 1 low, 2 medium, 3 high; used in priority scoring |

### `skill_aliases`
Alternative spellings per skill. `alias` is unique across the table.

### `extracted_skills`
Skill mentions found in a listing. One row per listing and skill
(`uq_extracted_job_skill`).

| Column | Notes |
|--------|-------|
| job_id, skill_id | FKs, cascade delete |
| original_phrase | the text that matched |
| confidence | 0–1 |
| method | dictionary, regex, fuzzy |

### `skill_demand_snapshots`
Monthly demand per skill, rebuilt after each import.

| Column | Notes |
|--------|-------|
| skill_id, period | period is `YYYY-MM`, unique pair |
| count, sample_size | listings with the skill, listings in the month |
| demand_percentage | count ÷ sample_size × 100 |

### `skill_relationships`
Skill pairs that appear together. `strength` is the Jaccard index:
shared listings ÷ listings with either skill. Unique on the ordered pair.

### `user_skills`
The user's own skills with a proficiency level: beginner, intermediate,
advanced or expert. Unique per user and skill.

### `career_targets`
A role the user wants to reach. Unique per user and role. Stores `last_coverage`
and `last_analyzed_at` for quick display.

### `role_skill_requirements`
Per-role skill frequency from the listings. Rebuilt after each import.

| Column | Notes |
|--------|-------|
| role_name, skill_id | unique pair |
| listing_count | listings of this role that mention the skill |
| role_sample_size | listings of this role |
| frequency | percentage 0–100 |

### `career_gap_results`
One row per target and skill (`uq_gap_target_skill`) from the latest analysis.

| Column | Notes |
|--------|-------|
| target_id, skill_id | FKs |
| gap_level | possessed, insufficient, missing |
| priority | high, medium, low |
| requirement_frequency | from `role_skill_requirements` |
| priority_score | weighted score, higher is more urgent |
| explanation | sentence shown in the UI |

### `learning_plans`
A saved plan for a user, optionally tied to a career target. `status` is active,
completed or archived. Deleting a target sets `target_id` to NULL.

### `learning_plan_items`
One skill per plan (`uq_plan_skill`).

| Column | Notes |
|--------|-------|
| plan_id, skill_id | FKs, cascade delete |
| priority | high, medium, low |
| status | todo, in_progress, done |
| target_date, notes | optional |

## Derived data lifecycle

1. Import writes `job_sources`, `job_listings` and `extracted_skills`.
2. `recompute_derived` rebuilds `skill_demand_snapshots`,
   `skill_relationships` and `role_skill_requirements` from the listings.
3. Gap analysis writes `career_gap_results` and updates the target summary.
4. Plans are user data and are never rebuilt by an import.

`clear_listing_data` (admin reset) deletes listings and derived tables but keeps
users, skills, targets and plans.

## Indexes and constraints

- Unique: user email, source name, skill name, alias, source + external id,
  job + skill, skill + period, relationship pair, role + skill, user + skill,
  user + target, target + skill, plan + skill.
- Indexed: `job_listings.posted_at`, `title`, `role`, `location`,
  `experience_level`, `content_hash`; `extracted_skills.job_id`, `skill_id`.
- Cascade deletes keep listing-derived rows consistent. Skill rows are shared:
  deleting a skill removes its mentions, requirements and plan items.

## Sample dataset

`backend/app/nlp/sample_data.py` builds 240 listings over 12 months with a fixed
random seed. Each listing has `is_sample=true`, source "SkillCurrent Synthetic
Sample", and a role from 13 options. Growth and decline skills are limited by
role affinity so the sample stays coherent. The data is clearly labelled in the
UI and must not be read as market-wide evidence.
