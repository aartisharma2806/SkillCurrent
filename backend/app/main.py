"""SkillCurrent API application."""
from __future__ import annotations

import logging
import threading
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import inspect as sa_inspect, select, text
from sqlalchemy.orm import Session

from .config import CORS_ORIGINS, DATABASE_URL, IS_VERCEL, LOG_LEVEL, SEED_SAMPLE_DATA, validate_secret_key
from .database import Base, DATABASE_META, SessionLocal, engine, safe_db_error_summary
from .models import JobListing
from .nlp.extractor import extractor_engine_name
from .routers import analytics, auth, career, engagement, internships, jobs, plans, roles, skills, sources
from .services import ingest, internships as internship_service
from .seed import create_accounts

logger = logging.getLogger("skillcurrent")
logging.basicConfig(level=getattr(logging, LOG_LEVEL, logging.INFO))

# Arbitrary fixed 64-bit advisory lock ID for coordinating startup DDL & taxonomy seeding.
_STARTUP_ADVISORY_LOCK_KEY = 48271936401528371
_LOCAL_SCHEMA_LOCK = threading.Lock()

_COLUMN_MIGRATIONS: list[tuple[str, str, str]] = [
    ("job_sources", "adapter", "ALTER TABLE job_sources ADD COLUMN adapter VARCHAR(40)"),
    ("job_sources", "endpoint_url", "ALTER TABLE job_sources ADD COLUMN endpoint_url VARCHAR(500)"),
    ("job_sources", "config_json", "ALTER TABLE job_sources ADD COLUMN config_json TEXT"),
    ("job_sources", "enabled", "ALTER TABLE job_sources ADD COLUMN enabled BOOLEAN DEFAULT TRUE"),
    ("job_listings", "collected_at", "ALTER TABLE job_listings ADD COLUMN collected_at TIMESTAMP WITH TIME ZONE"),
    ("job_listings", "extra_metadata", "ALTER TABLE job_listings ADD COLUMN extra_metadata TEXT"),
    ("users", "token_version", "ALTER TABLE users ADD COLUMN token_version INTEGER DEFAULT 0"),
    ("users", "email_verified", "ALTER TABLE users ADD COLUMN email_verified BOOLEAN DEFAULT TRUE"),
    ("refresh_tokens", "revoked_at", "ALTER TABLE refresh_tokens ADD COLUMN revoked_at TIMESTAMP WITH TIME ZONE"),
    ("refresh_tokens", "revoked_reason", "ALTER TABLE refresh_tokens ADD COLUMN revoked_reason VARCHAR(32)"),
    ("refresh_tokens", "replaced_by_id", "ALTER TABLE refresh_tokens ADD COLUMN replaced_by_id INTEGER"),
    ("learning_plan_items", "stage", "ALTER TABLE learning_plan_items ADD COLUMN stage VARCHAR(20)"),
    ("learning_plan_items", "roadmap_order", "ALTER TABLE learning_plan_items ADD COLUMN roadmap_order INTEGER"),
    ("learning_plan_items", "estimated_hours", "ALTER TABLE learning_plan_items ADD COLUMN estimated_hours INTEGER"),
    ("learning_plan_items", "prerequisites", "ALTER TABLE learning_plan_items ADD COLUMN prerequisites TEXT"),
    ("learning_plan_items", "resources", "ALTER TABLE learning_plan_items ADD COLUMN resources TEXT"),
    ("learning_plan_items", "milestones", "ALTER TABLE learning_plan_items ADD COLUMN milestones TEXT"),
    ("learning_plan_items", "project", "ALTER TABLE learning_plan_items ADD COLUMN project TEXT"),
]


def _get_existing_schema(conn) -> dict[str, set[str]]:
    """Return {table_name: {column_names}} in a single query on PostgreSQL."""
    if conn.dialect.name == "postgresql":
        rows = conn.execute(
            text(
                "SELECT table_name, column_name "
                "FROM information_schema.columns "
                "WHERE table_schema = 'public'"
            )
        ).all()
        schema: dict[str, set[str]] = {}
        for table_name, column_name in rows:
            schema.setdefault(table_name, set()).add(column_name)
        return schema
    insp = sa_inspect(conn)
    return {
        tbl: {col["name"] for col in insp.get_columns(tbl)}
        for tbl in insp.get_table_names()
    }


def _schema_missing(existing: dict[str, set[str]]) -> tuple[bool, list[tuple[str, str, str]]]:
    """Check whether any ORM table or migrated column is missing."""
    needs_create = any(
        table_name not in existing for table_name in Base.metadata.tables
    )
    missing_cols = [
        item for item in _COLUMN_MIGRATIONS
        if item[0] in existing and item[1] not in existing[item[0]]
    ]
    # Also note tables that don't yet exist won't have columns missing after create_all.
    if not needs_create:
        for table_name, table in Base.metadata.tables.items():
            existing_cols = existing.get(table_name, set())
            for col in table.columns:
                if col.name not in existing_cols:
                    return True, missing_cols
    return needs_create, missing_cols


def _migrate_columns(conn, missing_cols: list[tuple[str, str, str]] | None = None) -> None:
    """Add missing columns introduced after the first release (idempotent)."""
    if missing_cols is None:
        existing = _get_existing_schema(conn)
        missing_cols = [
            item for item in _COLUMN_MIGRATIONS
            if item[0] in existing and item[1] not in existing[item[0]]
        ]
    backfill_collected_at = False
    for _table, col, stmt in missing_cols:
        try:
            conn.execute(text(stmt))
            conn.commit()
            if col == "collected_at":
                backfill_collected_at = True
        except Exception:
            conn.rollback()
    if backfill_collected_at:
        try:
            conn.execute(text("UPDATE job_listings SET collected_at = created_at WHERE collected_at IS NULL"))
            conn.commit()
        except Exception:
            conn.rollback()


def _taxonomy_ready(conn) -> bool:
    """Check in one round-trip whether skills and aliases already match the curated taxonomy."""
    expected_skills, expected_aliases = ingest.expected_taxonomy_counts()
    row = conn.execute(
        text("SELECT (SELECT COUNT(*) FROM skills), (SELECT COUNT(*) FROM skill_aliases)")
    ).one()
    return int(row[0] or 0) >= expected_skills and int(row[1] or 0) >= expected_aliases


def _ensure_schema(target_engine, *, ensure_tax: bool = False) -> None:
    """Ensure tables, columns, and optional taxonomy exist without concurrent DDL races."""
    with target_engine.connect() as conn:
        is_pg = conn.dialect.name == "postgresql"
        existing = _get_existing_schema(conn)
        needs_create, missing_cols = _schema_missing(existing)
        needs_tax = ensure_tax and (needs_create or not _taxonomy_ready(conn))
        if not needs_create and not missing_cols and not needs_tax:
            return

        if is_pg:
            conn.commit()
            conn.execute(text("SELECT pg_advisory_lock(:k)"), {"k": _STARTUP_ADVISORY_LOCK_KEY})
            conn.commit()
        else:
            conn.commit()
            _LOCAL_SCHEMA_LOCK.acquire()
        try:
            # Re-check after acquiring the lock so racing containers/threads skip duplicate DDL.
            existing = _get_existing_schema(conn)
            needs_create, missing_cols = _schema_missing(existing)
            if needs_create:
                Base.metadata.create_all(bind=conn)
                conn.commit()
                # Recompute missing columns only for tables that pre-existed create_all.
                existing = _get_existing_schema(conn)
                missing_cols = [
                    item for item in _COLUMN_MIGRATIONS
                    if item[0] in existing and item[1] not in existing[item[0]]
                ]
            if missing_cols:
                _migrate_columns(conn, missing_cols)
            if ensure_tax and not _taxonomy_ready(conn):
                conn.commit()
                with Session(bind=conn) as locked_db:
                    ingest.ensure_taxonomy(locked_db)
                conn.commit()
        finally:
            if is_pg:
                try:
                    conn.execute(text("SELECT pg_advisory_unlock(:k)"), {"k": _STARTUP_ADVISORY_LOCK_KEY})
                    conn.commit()
                except Exception:
                    conn.rollback()
            else:
                _LOCAL_SCHEMA_LOCK.release()


@asynccontextmanager
async def lifespan(app: FastAPI):
    validate_secret_key()
    try:
        _ensure_schema(engine, ensure_tax=True)
    except Exception as exc:
        logger.error(
            "database_startup_failed mode=%s host=%s port=%s %s",
            DATABASE_META.get("connection_mode"),
            DATABASE_META.get("hostname"),
            DATABASE_META.get("port"),
            safe_db_error_summary(exc, DATABASE_URL),
        )
        raise
    db = SessionLocal()
    try:
        create_accounts(db)
        has_listings = db.scalar(select(JobListing.id).limit(1)) is not None
        if not has_listings and SEED_SAMPLE_DATA:
            logger.info("No listings found; loading the labelled sample dataset.")
            ingest.seed_sample_dataset(db)
        try:
            expired = internship_service.mark_expired_internships(db)
            if expired:
                db.commit()
                logger.info("Marked %s past-deadline internships as expired.", expired)
        except Exception:
            db.rollback()
    finally:
        db.close()
    logger.info("Extraction engine: %s", extractor_engine_name())
    if IS_VERCEL and engine.url.get_backend_name() == "sqlite":
        logger.warning(
            "Running on Vercel with ephemeral SQLite! Set DATABASE_URL to hosted PostgreSQL "
            "so registered accounts, refresh sessions, and imported listings persist."
        )
    yield


app = FastAPI(
    title="SkillCurrent API",
    description="Skill demand and career gap intelligence. All analytics are computed from the stored listings.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "geolocation=(), microphone=(), camera=()")
    if request.url.scheme == "https":
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    if request.url.path.startswith("/assets/") and response.status_code == 200:
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    return response

for router_module in (analytics, auth, jobs, internships, engagement, skills, roles, career, plans, sources):
    app.include_router(router_module.router, prefix="/api")


@app.get("/api/health")
def health() -> dict:
    return {
        "status": "ok",
        "extraction_engine": extractor_engine_name(),
        "database": engine.url.get_backend_name(),
    }


@app.exception_handler(Exception)
async def unhandled_error(request: Request, exc: Exception) -> JSONResponse:  # pragma: no cover
    logger.exception("Unhandled error on %s", request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})


# ---- optional single-container deployment: serve the built frontend ----
_DIST_CANDIDATES = (
    Path(__file__).resolve().parents[2] / "frontend" / "dist",  # repo: <root>/backend/app/main.py
    Path(__file__).resolve().parents[1] / "frontend" / "dist",  # container: /app/app/main.py
)
DIST = next((c for c in _DIST_CANDIDATES if (c / "index.html").is_file()), _DIST_CANDIDATES[0])
if (DIST / "index.html").is_file():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def spa(full_path: str):
        if full_path == "api" or full_path.startswith("api/"):
            return JSONResponse(status_code=404, content={"detail": "Not found"})
        candidate = DIST / full_path
        if full_path and candidate.is_file():
            # Ensure index.html / root files are never served stale from browser/CDN caches.
            resp = FileResponse(candidate)
            if full_path.endswith(".html"):
                resp.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
                resp.headers["Pragma"] = "no-cache"
                resp.headers["Expires"] = "0"
            return resp
        return FileResponse(
            DIST / "index.html",
            headers={
                "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
                "Pragma": "no-cache",
                "Expires": "0",
            },
        )
