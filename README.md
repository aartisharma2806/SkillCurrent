# SkillCurrent

Skill demand and career gap intelligence. SkillCurrent stores job listings, extracts
skills from their text, and turns the extracted data into dashboards, gap analyses
and learning plans.

The repository ships with a **labelled synthetic sample dataset** (240 listings,
13 job roles). Every screen states that the data is sample data, with its sample
size, source and date range.

---

## Stack

| Layer      | Technology |
|------------|------------|
| Frontend   | React 18, TypeScript, Vite 5, Tailwind CSS 3, Recharts, lucide-react, React Router 6 |
| Backend    | Python 3.11+, FastAPI, SQLAlchemy 2, Pydantic 2, PyJWT |
| Analysis   | pandas, NumPy, scikit-learn (TF-IDF fuzzy matching), NetworkX |
| NLP        | spaCy PhraseMatcher (blank English pipeline) with a regex fallback |
| Database   | PostgreSQL 16 (SQLite works for local tests and quick runs) |

---

## What the app does

1. **Ingest** — upload a CSV of listings, or load the labelled sample dataset.
2. **Extract** — normalise the text, then match a curated skill taxonomy with
   spaCy phrase patterns, longest match first, with a TF-IDF character n-gram
   stage for spelling variants. Weak aliases (`react`, `go`) need a capital letter.
3. **Analyse** — demand share, trends, emerging and declining skills,
   co-occurrence graph, per-role requirements and quality metrics.
4. **Compare** — weighted coverage of a target role against the user's own skills,
   with a ranked gap list and the reason for each priority.
5. **Plan** — add gap skills to a learning plan, track status and dates.

---

## Quick start

### 1. Database

Use an existing PostgreSQL server, or start a local cluster:

```bash
initdb -D .pgdata -U postgres --auth=trust
pg_ctl -D .pgdata -o "-p 5544" -l .pg.log start
createdb -h 127.0.0.1 -p 5544 -U postgres skillcurrent
```

Then set `DATABASE_URL` in `backend/.env` (copy `backend/.env.example` first):

```
DATABASE_URL=postgresql+psycopg://postgres@127.0.0.1:5544/skillcurrent
SECRET_KEY=<long random string>
```

With no `DATABASE_URL`, the backend uses `backend/skillcurrent.db` (SQLite).

### 2. Backend

```bash
python -m venv .venv
.venv/Scripts/pip install -r backend/requirements.txt     # Windows
# source .venv/bin/activate && pip install -r backend/requirements.txt   # macOS / Linux

cd backend
PYTHONPATH=. ../.venv/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

On first start the app creates the tables, loads the skills taxonomy, seeds the
sample dataset and creates the two starter accounts. API docs: <http://127.0.0.1:8000/docs>.

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open <http://127.0.0.1:5173>. The dev server proxies `/api` to `127.0.0.1:8000`.

### Starter accounts (development only)

The seed creates an admin account and, by default, a demo student account. These
are for local development. In production set strong `ADMIN_PASSWORD` and
`SEED_DEMO_ACCOUNT=false`, and do not expose the credentials.

---

## Pages

| Route | Purpose |
|-------|---------|
| `/` | Market overview: KPIs, demand trend, top skills, categories, roles, locations, fastest movers |
| `/jobs` | Searchable listing table with a detail panel that shows extracted skills and confidence |
| `/demand` | Skill demand table with filters and a per-skill trend chart |
| `/emerging` | Emerging, declining and stable skills for equal-length windows |
| `/relationships` | Skill co-occurrence graph and top pairs |
| `/career` | Target role selection, profile skills, gap analysis and priority list |
| `/roles` | Per-role requirements and a comparison of up to four roles |
| `/planner` | Priority-ordered learning list from the latest gap analysis |
| `/plans` | Saved learning plans, item status and progress |
| `/sources` | Data provenance, import status and quality checks |
| `/settings` | Profile, preferences and skill proficiency |

---

## Tests

```bash
cd backend
PYTHONPATH=. ../.venv/Scripts/python.exe -m pytest tests -q
```

The suite uses a temporary SQLite database and covers extraction, analytics and
the main API flows. Extraction quality is measured on 14 hand-labelled snippets
in `backend/tests/fixtures/labeled_jobs.json` and on an independent
305-example set in `backend/tests/fixtures/eval_jobs.json`:

| Metric | Value |
|--------|-------|
| Precision | 1.000 (dev set) / 1.000 (305-example eval set) |
| Recall | 1.000 (dev set) / 1.000 (305-example eval set) |
| F1 | 1.000 (dev set) / 1.000 (305-example eval set) |

Build the frontend with `cd frontend && npm run build`. The backend serves
`frontend/dist` when it exists, so one process can host API and UI.

---

## CSV import

`POST /api/jobs/import` (admin only) accepts a CSV with these columns:

`title, company, location, description, posted_at, experience_level,
employment_type, source_url, external_id`

Extra columns are ignored. Rows are rejected when the description is too short
or the title is missing, and duplicates are blocked by content hash.

## Limits

- All figures describe the listings that are stored. They are not market-wide
  forecasts.
- The coverage score is a weighted match against the sample. It is not a hiring
  probability.
- Small samples (under 5 listings) make percentages unstable, and the UI marks
  the threshold used for emerging skills.
- SkillCurrent does not scrape job boards. It imports uploaded CSV files, or data
  from a licensed source or a permitted API.

## Documentation

- [ARCHITECTURE.md](ARCHITECTURE.md) — components, data flow, design decisions
- [DATABASE.md](DATABASE.md) — schema, relationships and derived tables
