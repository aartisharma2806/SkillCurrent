# SkillCurrent — architecture

## Overview

```
Browser (React SPA)
   │  fetch /api/*  (Vite proxy in development)
   ▼
FastAPI application
   ├── routers/     auth, jobs, skills, analytics, roles, career, plans, sources
   ├── services/    ingest (import, dedupe, seeding, recompute)
   ├── nlp/         taxonomy, extractor, sample_data
   ├── analytics/   engine (demand, trends, graph, quality), career (gap analysis)
   └── models.py    SQLAlchemy ORM, 14 tables
   ▼
PostgreSQL (or SQLite for tests)
```

The backend is stateless: every analytic is computed from the stored listings on
request, so results always match the current database.

## Backend modules

| File | Responsibility |
|------|----------------|
| `app/main.py` | App factory, startup seeding, CORS, router mounting, optional SPA hosting from `frontend/dist` |
| `app/config.py` | Environment settings (database URL, JWT secret, CORS origins, seed accounts) |
| `app/database.py` | Engine, session factory, `get_db` dependency |
| `app/models.py` | ORM models (see `DATABASE.md`) |
| `app/security.py` | scrypt password hashing (`hashlib.scrypt`) and JWT creation/validation |
| `app/deps.py` | `get_current_user`, `require_admin` dependencies |
| `app/schemas.py` | Pydantic request and response models |
| `app/nlp/taxonomy.py` | ~135 skills with category, difficulty, aliases and weak aliases; role keyword map |
| `app/nlp/extractor.py` | Text cleaning, spaCy `PhraseMatcher` stage, regex fallback, TF-IDF fuzzy stage |
| `app/nlp/sample_data.py` | Deterministic synthetic dataset generator |
| `app/services/ingest.py` | Taxonomy sync, row validation, dedupe by content hash, role mapping, extraction, derived-table rebuild |
| `app/analytics/engine.py` | pandas data frames and every market analytic |
| `app/analytics/career.py` | Coverage score, priority score, explanations |
| `app/seed.py` | Manual seed command (taxonomy, sample data, accounts) |

### Extraction pipeline

1. **Clean** — lower-case copy, strip HTML and punctuation noise.
2. **spaCy stage** — `PhraseMatcher` with the blank English pipeline. Patterns are
   built from the canonical name and strong aliases. Longest match wins and the
   matched span is removed so `React Native` is not also counted as `React`.
3. **Regex stage** — word-boundary patterns for skills with symbols (`C++`, `C#`,
   `.NET`, `CI/CD`) and for any skill that spaCy did not return.
4. **Fuzzy stage** — TF-IDF over character 3–5-grams, cosine similarity ≥ 0.82,
   for spelling variants that the first two stages missed. Each fuzzy match is
   stored with lower confidence.
5. **Weak aliases** — ambiguous words such as `react` and `go` only count when
   they appear with a capital letter, so "we react to alerts" is not React.

Each detected skill row stores the original phrase, a confidence in 0–1 and the
method (`dictionary`, `regex`, `fuzzy`). The engine name is reported by
`/api/health` as `spacy:tokenizer+regex`.

### Role mapping

Listing titles map to one of 13 roles through keyword rules in `taxonomy.py`.
The role is used for per-role requirements, the role filter and gap analysis.

### Analytics

`engine.py` loads listings, extracted skills and skills into pandas frames, then:

- **demand** — share of filtered listings that mention a skill, plus a change
  against a comparison window. When no older data exists, the earlier half of
  the selected range is used and `comparison_basis` says so in the response.
- **trend** — monthly counts and share for one skill or the top five skills.
- **emerging** — two equal-length windows; a skill needs at least 2 percentage
  points of growth and a minimum sample in both windows.
- **relationships** — co-occurrence counts and Jaccard strength; the graph view
  keeps the strongest edges per node for readability.
- **role requirements** — per-role listing frequency, stored in
  `role_skill_requirements`.
- **quality** — missing fields, listings without skills, mean confidence.

Every response that carries a figure also carries `sample_size`, the date range
and the source label. The UI shows them under each chart.

### Career gap analysis

`career.py` computes:

- **coverage** — Σ(requirement frequency × proficiency weight) ÷ Σ(requirement
  frequency), using weights beginner 0.35, intermediate 0.65, advanced 0.90,
  expert 1.00.
- **priority score** — requirement frequency, current demand, relatedness to the
  user's existing skills and skill difficulty. Scores become High, Medium or Low.
- **explanation** — one sentence per gap that names the frequency, the sample
  size and the demand share, so the number is traceable.

The coverage score measures a match against the stored sample. It is not a
hiring probability, and the UI states this next to the figure.

## Frontend

| Path | Role |
|------|------|
| `src/App.tsx` | Routes and layout shell |
| `src/components/AppLayout.tsx` | Sidebar, top bar, search, notifications, data status |
| `src/components/ui.tsx` | Card, badge, progress bar, empty and error states |
| `src/components/SkillsEditor.tsx` | Profile skill list with proficiency controls |
| `src/lib/api.ts` | Fetch wrapper, token handling, error messages |
| `src/lib/auth.tsx` | Auth context, login, register, logout |
| `src/lib/useAsync.ts` | Small data-loading hook with reload |
| `src/lib/charts.ts` | Shared chart colours, tooltips, provenance block |
| `src/lib/forceGraph.ts` | Deterministic force layout with collision spacing for the skill graph |

The client holds no business rules. All numbers come from the API.

## Deployment

- **Single container** — `npm run build` in `frontend`, then run uvicorn. When
  `frontend/dist` exists, FastAPI serves the assets and the SPA fallback. Unknown
  `/api/*` paths return JSON 404, not HTML.
- **Two services** — host the built frontend on a static host and the FastAPI app
  separately. Set `CORS_ORIGINS` to the frontend origin.
- Set `DATABASE_URL` and a strong `SECRET_KEY`. Change the seed account
  passwords, or turn `SEED_SAMPLE_DATA` off for a production dataset.
