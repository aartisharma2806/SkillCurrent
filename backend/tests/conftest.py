"""Test fixtures.

Tests run against a temporary SQLite database so they never touch the
development PostgreSQL data.
"""
from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

DB_PATH = Path(tempfile.gettempdir()) / "skillcurrent_test.db"
if DB_PATH.exists():
    DB_PATH.unlink()

os.environ["DATABASE_URL"] = f"sqlite:///{DB_PATH.as_posix()}"
os.environ["SECRET_KEY"] = "test-secret-key"
os.environ["SEED_SAMPLE_DATA"] = "true"
os.environ["ADMIN_EMAIL"] = "admin@skillcurrent.dev"
os.environ["ADMIN_PASSWORD"] = "AdminTest123"
os.environ["DEMO_EMAIL"] = "demo@skillcurrent.dev"
os.environ["DEMO_PASSWORD"] = "DemoTest123"
os.environ["SUPABASE_URL"] = ""
os.environ["SUPABASE_PUBLISHABLE_KEY"] = ""
os.environ["SUPABASE_ANON_KEY"] = ""
os.environ["SUPABASE_OTP_REQUIRED"] = "false"

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    """TestClient with the application lifespan (tables + sample seed) active."""
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="session", autouse=True)
def _app_started(client):
    """Start the app (tables + sample seed) for every test module."""
    yield


@pytest.fixture(scope="session")
def auth_headers(client):
    response = client.post(
        "/api/auth/login",
        json={"email": "demo@skillcurrent.dev", "password": "DemoTest123"},
    )
    assert response.status_code == 200, response.text
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture(scope="session")
def admin_headers(client):
    response = client.post(
        "/api/auth/login",
        json={"email": "admin@skillcurrent.dev", "password": "AdminTest123"},
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}
