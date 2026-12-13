"""Security-related checks for headers, rate limiting and token revocation."""
from __future__ import annotations

import os

import pytest

from app.rate_limit import login_limiter, register_limiter


@pytest.fixture(autouse=True)
def _reset_rate_limits():
    login_limiter._events.clear()
    register_limiter._events.clear()
    yield
    login_limiter._events.clear()
    register_limiter._events.clear()


def test_security_headers_present(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.headers.get("x-content-type-options") == "nosniff"
    assert response.headers.get("x-frame-options") == "DENY"


def test_rate_limit_login(client):
    # Exhaust the login attempt budget for one client IP.
    for _ in range(6):
        client.post("/api/auth/login", json={"email": "nope@example.com", "password": "wrong"})
    response = client.post("/api/auth/login", json={"email": "nope@example.com", "password": "wrong"})
    assert response.status_code == 429


def test_token_revoked_after_password_change(client, auth_headers):
    # Change password using the current token.
    response = client.post(
        "/api/auth/password",
        json={"current_password": "DemoTest123", "new_password": "NewPass1234"},
        headers=auth_headers,
    )
    assert response.status_code == 200
    # The old token should no longer be accepted.
    me = client.get("/api/auth/me", headers=auth_headers)
    assert me.status_code == 401
