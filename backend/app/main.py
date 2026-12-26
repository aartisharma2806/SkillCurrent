"""SkillCurrent API application."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select

from .config import CORS_ORIGINS, DATABASE_URL, IS_VERCEL, LOG_LEVEL, SEED_SAMPLE_DATA, validate_secret_key
from .database import Base, DATABASE_META, SessionLocal, engine, safe_db_error_summary
from .models import JobListing, User
from .nlp.extractor import extractor_engine_name
from .routers import analytics, auth, career, jobs, plans, roles, skills, sources
from .services import ingest
from .seed import create_accounts

logger = logging.getLogger("skillcurrent")
logging.basicConfig(level=getattr(logging, LOG_LEVEL, logging.INFO))


def _migrate_columns(engine) -> None:
    """Add columns introduced after the first release (idempotent)."""
    statements = [
        "ALTER TABLE job_sources ADD COLUMN adapter VARCHAR(40)",
        "ALTER TABLE job_sources ADD COLUMN endpoint_url VARCHAR(500)",
        "ALTER TABLE job_sources ADD COLUMN config_json TEXT",
        "ALTER TABLE job_sources ADD COLUMN enabled BOOLEAN DEFAULT TRUE",
        "ALTER TABLE job_listings ADD COLUMN collected_at TIMESTAMP WITH TIME ZONE",
        "ALTER TABLE job_listings ADD COLUMN extra_metadata TEXT",
        "ALTER TABLE users ADD COLUMN token_version INTEGER DEFAULT 0",
        "ALTER TABLE users ADD COLUMN email_verified BOOLEAN DEFAULT TRUE",
        "ALTER TABLE refresh_tokens ADD COLUMN revoked_at TIMESTAMP WITH TIME ZONE",
        "ALTER TABLE refresh_tokens ADD COLUMN revoked_reason VARCHAR(32)",
        "ALTER TABLE refresh_tokens ADD COLUMN replaced_by_id INTEGER",
        "ALTER TABLE learning_plan_items ADD COLUMN stage VARCHAR(20)",
        "ALTER TABLE learning_plan_items ADD COLUMN roadmap_order INTEGER",
        "ALTER TABLE learning_plan_items ADD COLUMN estimated_hours INTEGER",
        "ALTER TABLE learning_plan_items ADD COLUMN prerequisites TEXT",
        "ALTER TABLE learning_plan_items ADD COLUMN resources TEXT",
        "ALTER TABLE learning_plan_items ADD COLUMN milestones TEXT",
        "ALTER TABLE learning_plan_items ADD COLUMN project TEXT",
    ]
    # SQLite uses slightly different types; try each and ignore failures.
    with engine.connect() as conn:
        for stmt in statements:
            try:
                conn.execute(__import__("sqlalchemy").text(stmt))
                conn.commit()
            except Exception:
                conn.rollback()
        # Backfill collected_at from created_at where missing.
        try:
            conn.execute(__import__("sqlalchemy").text(
                "UPDATE job_listings SET collected_at = created_at WHERE collected_at IS NULL"
            ))
            conn.commit()
        except Exception:
            conn.rollback()


@asynccontextmanager
async def lifespan(app: FastAPI):
    validate_secret_key()
    try:
        Base.metadata.create_all(bind=engine)
        # Lightweight migration for columns added after the initial schema.
        _migrate_columns(engine)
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
        ingest.ensure_taxonomy(db)
        create_accounts(db)
        has_listings = db.scalar(select(JobListing.id).limit(1)) is not None
        if not has_listings and SEED_SAMPLE_DATA:
            logger.info("No listings found; loading the labelled sample dataset.")
            ingest.seed_sample_dataset(db)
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
    return response

for router_module in (analytics, auth, jobs, skills, roles, career, plans, sources):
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
            return FileResponse(candidate)
        return FileResponse(DIST / "index.html")
