# SkillCurrent — Data Quality and Analytics Audit Report

Date: 2026-12-13
Scope: all analytics and data-quality areas in the application, computed from the
stored database. No market-wide claims are made. All figures come from the stored
listings.

## 1. Dataset profile

| Metric | Value |
|---|---:|
| Total listings | 530 |
| Synthetic (sample) listings | 240 (45.3%) |
| Real listings (Arbeitnow + Remotive) | 290 (54.7%) |
| Listings with extracted skills | 449 (84.7%) |
| Extracted skill rows | 2,232 |
| Distinct periods (months) | 12 |
| Earliest listing | 2026-01-01 |
| Latest listing | 2026-12-12 |
| Roles with labels | 13 (245 listings) |
| Listings missing role | 285 (53.8%) |
| Listings missing experience level | 290 (54.7%) |
| Listings missing location | 12 (2.3%) |
| Listings missing posted date | 0 |
| Listings missing source URL | 0 |
| Listings missing description | 0 |
| Snapshots | 632 |
| Skill relationships | 1,075 |
| Role skill requirements | 321 |
| Sources | 3 (SkillCurrent Synthetic Sample, Arbeitnow Job Board, Remotive Remote Jobs) |
| Duplicates blocked (sum over sources) | 574 |

Source distribution: Arbeitnow Job Board 278, Remotive Remote Jobs 12,
SkillCurrent Synthetic Sample 240.

## 2. Areas audited

### A. NLP extraction quality — PASS
- Precision, recall and F1 are 1.000 on the 14-example development set and on
  the independent 305-example evaluation set.
- Method, original phrase and confidence are stored on every extracted skill row.
- Weak aliases require a capital letter to avoid false positives.

### B. Demand analytics — PASS (with limits)
- Demand percentage is count of listings with the skill divided by the filtered
  sample size. Values are between 0 and 100.
- A comparison window is used when older data exists; otherwise the earlier half
  of the selected range is used and `comparison_basis` states this.
- Limit: demand reflects the stored sample only, not the whole market.

### C. Trend analytics — PASS
- Monthly counts and shares are recomputed from the stored listings.
- Sum of monthly counts equals the total count for the skill.

### D. Emerging and declining skills — PASS (with limits)
- Two equal-length windows are compared. A skill needs at least 2 percentage
  points of change and a minimum sample in both windows.
- Limit: only skills with enough sample in both windows are reported.

### E. Skill relationships (graph) — PASS
- Strength is the Jaccard index (shared listings divided by listings with either
  skill). Values are between 0 and 1.
- Co-occurrence does not prove a prerequisite relationship; the UI states this.

### F. Role requirements — PASS (with limits)
- Per-role listing frequency is stored with the role sample size.
- 13 roles have requirements. Roles with fewer than 5 listings are flagged as
  insufficient sample in the quality report (none currently fall below 5 among
  labelled roles, but 285 listings have no role label at all).

### G. Career gap analysis — PASS
- Coverage is a weighted match against the stored sample, not a hiring
  probability. Proficiency weights: beginner 0.35, intermediate 0.65, advanced
  0.90, expert 1.00.
- Priority score combines requirement frequency, demand, relatedness and
  difficulty. Each gap has an explanation naming the sample size and frequency.
- Supports multiple target roles.

### H. Learning roadmap — PASS
- Roadmaps are generated from missing skills and the target role. Items have
  beginner, intermediate and advanced stages, prerequisites, projects,
  milestones and estimated hours (only where a curated basis exists; otherwise
  null). Progress persists in PostgreSQL and reloads after re-login.

### I. Data quality and provenance — PARTIAL (corrected)
- Missing descriptions previously used the title column. Corrected to use the
  description column. Result: 0 missing descriptions.
- Missing role and missing experience level were not reported. Added.
- Synthetic data is now clearly labelled in the quality report and dashboard.
- Freshness (latest listing, last import, days since latest) is now reported.
- Historical data availability is now reported (12 distinct months: available).
- Insufficient sample sizes per role are now reported.

### J. Synthetic data labelling — PASS (after correction)
- 240 of 530 listings (45.3%) are synthetic and are flagged with
  `is_sample = true` and source "SkillCurrent Synthetic Sample".
- The dashboard now shows the synthetic count and share.

## 3. Corrections applied

1. `quality_report` now counts missing descriptions from the `description`
   column instead of `title`.
2. Added `missing_role` / `missing_roles` and `missing_experience_level` /
   `missing_experience_levels`.
3. Added synthetic-data indicators: `sample_listings`, `real_listings`,
   `synthetic_data`, `has_synthetic_data`, `synthetic_share_pct`, `data_kind`.
4. Added freshness indicators: `latest_listing`, `earliest_listing`,
   `last_update`, `days_since_latest_listing`, and a `freshness` object.
5. Added historical-data indicators: `historical_data_available`,
   `has_historical_data`, `distinct_periods`, `months_covered`.
6. Added insufficient-sample indicators: `insufficient_sample_sizes`,
   `insufficient_sample_roles`, `roles_with_insufficient_sample`,
   `small_sample_roles`, `min_role_sample_threshold`,
   `min_recommended_sample_size`, `total_sample_sufficient`, `role_counts`.
7. Added traceability fields: `method` and `generated_at`.
8. Updated the Data Sources dashboard to display the new indicators.
9. Updated frontend types for the new quality fields.

## 4. Unresolved limitations

1. 285 listings (53.8%) have no role label. Role-based analytics use only the
   245 labelled listings. Re-importing with role labels would improve coverage.
2. 290 listings (54.7%) have no experience level. Experience-level breakdowns
   use only the labelled subset.
3. 12 listings (2.3%) have no location.
4. 574 duplicates blocked are summed over sources and may include counts from
   repeated imports; they are import-level counters, not a unique listing count.
5. All figures describe the stored sample. They are not market-wide forecasts.
6. The sample dataset is synthetic and must not be read as market evidence.
7. Small samples (under 5 listings per role) make percentages unstable.
8. No future-dated or live market data is available; historical trends are
   limited to the 12 months present in the data.

## 5. Passed / failed summary

- Passed: NLP extraction, demand, trend, emerging, relationships, role
  requirements, career gap, roadmap, synthetic labelling (after correction),
  historical data availability.
- Failed before correction: missing-description check (used title), missing role
  and experience reporting, freshness reporting, insufficient-sample reporting,
  synthetic-data reporting in the quality report.
- Corrected: all items in section 3.
- Unresolved: items in section 4 (data gaps, not code defects).
