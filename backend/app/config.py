"""Application settings loaded from environment / .env file."""
from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

DEFAULT_SQLITE = f"sqlite:///{(BASE_DIR / 'skillcurrent.db').as_posix()}"

ENVIRONMENT: str = os.getenv("APP_ENV", os.getenv("ENVIRONMENT", "development")).lower()
IS_VERCEL: bool = bool(os.getenv("VERCEL"))
_IS_PRODUCTION = ENVIRONMENT in {"production", "prod"}
LOG_LEVEL: str = os.getenv("LOG_LEVEL", "INFO").upper()
DATABASE_URL: str = os.getenv("DATABASE_URL", DEFAULT_SQLITE)
SECRET_KEY: str = os.getenv("SECRET_KEY", "dev-secret-change-me-in-production")
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_MINUTES: int = int(os.getenv("ACCESS_TOKEN_MINUTES", "60"))
# Sliding refresh-session lifetime: rotated on every refresh so active users remain signed in indefinitely.
REFRESH_TOKEN_DAYS: int = int(os.getenv("REFRESH_TOKEN_DAYS", "365"))

_DEFAULT_CORS = "http://127.0.0.1:5173,http://localhost:5173"
CORS_ORIGINS: list[str] = [
    o.strip() for o in os.getenv("CORS_ORIGINS", _DEFAULT_CORS).split(",") if o.strip()
]
_VERCEL_PROD_HOST = os.getenv("VERCEL_PROJECT_PRODUCTION_URL", "").strip()
if _VERCEL_PROD_HOST and f"https://{_VERCEL_PROD_HOST}" not in CORS_ORIGINS and "*" not in CORS_ORIGINS:
    CORS_ORIGINS.append(f"https://{_VERCEL_PROD_HOST}")

COOKIE_SECURE: bool = (
    os.getenv("COOKIE_SECURE", "true" if (_IS_PRODUCTION or IS_VERCEL) else "false").lower() == "true"
)
_raw_samesite = os.getenv("COOKIE_SAMESITE", "lax").lower()
COOKIE_SAMESITE: str = _raw_samesite if _raw_samesite in {"lax", "strict", "none"} else "lax"

TRUST_PROXY: bool = os.getenv("TRUST_PROXY", "true" if IS_VERCEL else "false").lower() == "true"
RATE_LIMIT_LOGIN_ATTEMPTS: int = int(os.getenv("RATE_LIMIT_LOGIN_ATTEMPTS", "5"))
RATE_LIMIT_LOGIN_WINDOW_SECONDS: int = int(os.getenv("RATE_LIMIT_LOGIN_WINDOW_SECONDS", "300"))
RATE_LIMIT_OTP_ATTEMPTS: int = int(os.getenv("RATE_LIMIT_OTP_ATTEMPTS", "5"))
RATE_LIMIT_OTP_WINDOW_SECONDS: int = int(os.getenv("RATE_LIMIT_OTP_WINDOW_SECONDS", "300"))

# Supabase Auth (URL + public publishable key; legacy anon key supported as fallback)
SUPABASE_URL: str = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
SUPABASE_PUBLISHABLE_KEY: str = (
    os.getenv("SUPABASE_PUBLISHABLE_KEY", "").strip()
    or os.getenv("SUPABASE_ANON_KEY", "").strip()
)
# Backwards-compatible alias for existing imports/tests
SUPABASE_ANON_KEY: str = SUPABASE_PUBLISHABLE_KEY
if SUPABASE_PUBLISHABLE_KEY.startswith("sb_secret_"):
    raise RuntimeError(
        "SUPABASE_PUBLISHABLE_KEY must be a publishable/anon key, never an sb_secret_ key."
    )
SUPABASE_OTP_ENABLED: bool = bool(SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY)
SUPABASE_OTP_REQUIRED: bool = (
    os.getenv("SUPABASE_OTP_REQUIRED", "true" if SUPABASE_OTP_ENABLED else "false").lower() == "true"
    and SUPABASE_OTP_ENABLED
)


def validate_secret_key() -> None:
    """Fail fast in production when the secret is weak or missing."""
    weak = {"", "dev-secret-change-me-in-production", "change-me", "secret"}
    if ENVIRONMENT in {"production", "prod"}:
        if SECRET_KEY in weak or len(SECRET_KEY) < 32:
            raise RuntimeError(
                "SECRET_KEY must be set to a strong value (at least 32 characters) in production."
            )
        if "*" in CORS_ORIGINS:
            raise RuntimeError("CORS_ORIGINS must not contain '*' in production.")
        if ADMIN_PASSWORD in {"", "change-me", "Admin@12345"}:
            raise RuntimeError("ADMIN_PASSWORD must be changed from the default in production.")
        if SEED_DEMO_ACCOUNT:
            raise RuntimeError("SEED_DEMO_ACCOUNT must be false in production.")
        if DATABASE_URL.strip().lower().startswith("sqlite"):
            raise RuntimeError(
                "DATABASE_URL must point to durable PostgreSQL in production, never SQLite."
            )


ADMIN_EMAIL: str = os.getenv("ADMIN_EMAIL", "admin@skillcurrent.dev")
ADMIN_PASSWORD: str = os.getenv("ADMIN_PASSWORD", "Admin@12345")
CRON_SECRET: str = os.getenv("CRON_SECRET", "").strip()
DEMO_EMAIL: str = os.getenv("DEMO_EMAIL", "demo@skillcurrent.dev")
DEMO_PASSWORD: str = os.getenv("DEMO_PASSWORD", "Demo@12345")
SEED_SAMPLE_DATA: bool = os.getenv("SEED_SAMPLE_DATA", "false" if _IS_PRODUCTION else "true").lower() == "true"
SEED_DEMO_ACCOUNT: bool = os.getenv("SEED_DEMO_ACCOUNT", "false" if _IS_PRODUCTION else "true").lower() == "true"
