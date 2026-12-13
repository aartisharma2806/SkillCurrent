"""Application settings loaded from environment / .env file."""
from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

DEFAULT_SQLITE = f"sqlite:///{(BASE_DIR / 'skillcurrent.db').as_posix()}"

ENVIRONMENT: str = os.getenv("APP_ENV", os.getenv("ENVIRONMENT", "development")).lower()
LOG_LEVEL: str = os.getenv("LOG_LEVEL", "INFO").upper()
DATABASE_URL: str = os.getenv("DATABASE_URL", DEFAULT_SQLITE)
SECRET_KEY: str = os.getenv("SECRET_KEY", "dev-secret-change-me-in-production")
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_MINUTES: int = int(os.getenv("ACCESS_TOKEN_MINUTES", "60"))
CORS_ORIGINS: list[str] = [
    o.strip() for o in os.getenv(
        "CORS_ORIGINS", "http://127.0.0.1:5173,http://localhost:5173"
    ).split(",") if o.strip()
]
TRUST_PROXY: bool = os.getenv("TRUST_PROXY", "false").lower() == "true"
RATE_LIMIT_LOGIN_ATTEMPTS: int = int(os.getenv("RATE_LIMIT_LOGIN_ATTEMPTS", "5"))
RATE_LIMIT_LOGIN_WINDOW_SECONDS: int = int(os.getenv("RATE_LIMIT_LOGIN_WINDOW_SECONDS", "300"))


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
_IS_PRODUCTION = ENVIRONMENT in {"production", "prod"}
ADMIN_EMAIL: str = os.getenv("ADMIN_EMAIL", "admin@skillcurrent.dev")
ADMIN_PASSWORD: str = os.getenv("ADMIN_PASSWORD", "Admin@12345")
DEMO_EMAIL: str = os.getenv("DEMO_EMAIL", "demo@skillcurrent.dev")
DEMO_PASSWORD: str = os.getenv("DEMO_PASSWORD", "Demo@12345")
SEED_SAMPLE_DATA: bool = os.getenv("SEED_SAMPLE_DATA", "false" if _IS_PRODUCTION else "true").lower() == "true"
SEED_DEMO_ACCOUNT: bool = os.getenv("SEED_DEMO_ACCOUNT", "false" if _IS_PRODUCTION else "true").lower() == "true"
