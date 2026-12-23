"""Security-related checks for headers, rate limiting, refresh rotation, and Supabase OTP."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

import httpx
import jwt
import pytest

from app import config
from app.rate_limit import login_limiter, otp_limiter, register_limiter
from app.routers import auth as auth_router
from app.services import supabase_auth


@pytest.fixture(autouse=True)
def _reset_rate_limits():
    login_limiter._events.clear()
    register_limiter._events.clear()
    otp_limiter._events.clear()
    yield
    login_limiter._events.clear()
    register_limiter._events.clear()
    otp_limiter._events.clear()


def test_security_headers_present(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.headers.get("x-content-type-options") == "nosniff"
    assert response.headers.get("x-frame-options") == "DENY"


def test_rate_limit_login_allows_valid_and_blocks_failures(client):
    # Six valid logins from the same IP should never lock users out.
    for _ in range(6):
        ok = client.post("/api/auth/login", json={"email": "demo@skillcurrent.dev", "password": "DemoTest123"})
        assert ok.status_code == 200

    # Exhaust the login failure budget for one client IP.
    for _ in range(5):
        bad = client.post("/api/auth/login", json={"email": "nope@example.com", "password": "wrong"})
        assert bad.status_code == 401
    response = client.post("/api/auth/login", json={"email": "nope@example.com", "password": "wrong"})
    assert response.status_code == 429


def test_refresh_rotation_expired_access_and_logout(client):
    reg = client.post(
        "/api/auth/register",
        json={
            "name": "Refresh Tester",
            "email": "  refresh.user@example.com  ",
            "password": "Password123",
            "experience_level": "entry",
        },
    )
    assert reg.status_code == 201, reg.text
    first_cookie = reg.cookies.get(auth_router.REFRESH_COOKIE_NAME)
    assert first_cookie
    set_cookie_hdr = reg.headers.get("set-cookie", "")
    assert "HttpOnly" in set_cookie_hdr
    assert "Path=/api/auth" in set_cookie_hdr

    # Simulate an expired access token.
    expired = jwt.encode(
        {
            "sub": str(reg.json()["user"]["id"]),
            "email": "refresh.user@example.com",
            "role": "student",
            "type": "access",
            "token_version": 0,
            "iat": datetime.now(timezone.utc) - timedelta(hours=2),
            "exp": datetime.now(timezone.utc) - timedelta(hours=1),
        },
        config.SECRET_KEY,
        algorithm=config.JWT_ALGORITHM,
    )
    me_expired = client.get("/api/auth/me", headers={"Authorization": f"Bearer {expired}"})
    assert me_expired.status_code == 401

    # Rotate via refresh cookie.
    refreshed = client.post("/api/auth/refresh", cookies={auth_router.REFRESH_COOKIE_NAME: first_cookie})
    assert refreshed.status_code == 200, refreshed.text
    second_cookie = refreshed.cookies.get(auth_router.REFRESH_COOKIE_NAME)
    assert second_cookie and second_cookie != first_cookie

    # New access token works immediately.
    me_ok = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {refreshed.json()['access_token']}"},
    )
    assert me_ok.status_code == 200

    # Reusing the old rotated refresh token is rejected.
    reuse = client.post("/api/auth/refresh", cookies={auth_router.REFRESH_COOKIE_NAME: first_cookie})
    assert reuse.status_code == 401

    # Logout revokes the active refresh token.
    out = client.post("/api/auth/logout", cookies={auth_router.REFRESH_COOKIE_NAME: second_cookie})
    assert out.status_code == 200
    after_logout = client.post("/api/auth/refresh", cookies={auth_router.REFRESH_COOKIE_NAME: second_cookie})
    assert after_logout.status_code == 401


def test_auth_config_and_unconfigured_otp(client):
    cfg = client.get("/api/auth/config")
    assert cfg.status_code == 200
    assert cfg.json()["otp_enabled"] is False
    send = client.post("/api/auth/otp/send", json={"email": "otp.check@example.com"})
    assert send.status_code == 503


def test_supabase_otp_registration_and_verification(client, monkeypatch):
    monkeypatch.setattr(config, "SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setattr(config, "SUPABASE_ANON_KEY", "test-anon-key")
    monkeypatch.setattr(config, "SUPABASE_OTP_ENABLED", True)
    monkeypatch.setattr(config, "SUPABASE_OTP_REQUIRED", True)
    monkeypatch.setattr(supabase_auth, "SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setattr(supabase_auth, "SUPABASE_ANON_KEY", "test-anon-key")

    sent_emails: list[str] = []

    def fake_send(email: str) -> None:
        sent_emails.append(email)

    def fake_verify(email: str, token: str) -> dict:
        if token != "654321":
            raise supabase_auth.SupabaseAuthError(401, "Invalid or expired verification code.")
        return {"user": {"email": email}}

    monkeypatch.setattr(auth_router, "send_email_otp", fake_send)
    monkeypatch.setattr(auth_router, "verify_email_otp", fake_verify)

    reg = client.post(
        "/api/auth/register",
        json={
            "name": "OTP Student",
            "email": "otp.student@example.com",
            "password": "Password123",
            "experience_level": "intern",
        },
    )
    assert reg.status_code == 201, reg.text
    assert reg.json()["requires_otp"] is True
    assert reg.json()["access_token"] == ""
    assert sent_emails == ["otp.student@example.com"]

    # Login before OTP verification is blocked with 403.
    blocked = client.post(
        "/api/auth/login",
        json={"email": "otp.student@example.com", "password": "Password123"},
    )
    assert blocked.status_code == 403

    # Wrong OTP is rejected with 401.
    bad_otp = client.post(
        "/api/auth/otp/verify",
        json={"email": "otp.student@example.com", "token": "000000"},
    )
    assert bad_otp.status_code == 401

    # Correct OTP verifies account and issues session + refresh cookie.
    ok_otp = client.post(
        "/api/auth/otp/verify",
        json={"email": "otp.student@example.com", "token": "654321"},
    )
    assert ok_otp.status_code == 200, ok_otp.text
    assert ok_otp.json()["access_token"]
    assert ok_otp.json()["user"]["email_verified"] is True
    assert ok_otp.cookies.get(auth_router.REFRESH_COOKIE_NAME)

    # Login after verification succeeds.
    after = client.post(
        "/api/auth/login",
        json={"email": "otp.student@example.com", "password": "Password123"},
    )
    assert after.status_code == 200


def test_supabase_client_transport(monkeypatch):
    monkeypatch.setattr(supabase_auth, "SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setattr(supabase_auth, "SUPABASE_ANON_KEY", "test-anon-key")

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["apikey"] == "test-anon-key"
        if request.url.path == "/auth/v1/otp":
            return httpx.Response(200, json={})
        if request.url.path == "/auth/v1/verify":
            return httpx.Response(200, json={"access_token": "sb-token"})
        return httpx.Response(404, json={"msg": "not found"})

    mock_client = httpx.Client(transport=httpx.MockTransport(handler))
    supabase_auth.send_email_otp("user@example.com", client=mock_client)
    result = supabase_auth.verify_email_otp("user@example.com", "123456", client=mock_client)
    assert result["access_token"] == "sb-token"


def test_token_revoked_after_password_change(client):
    login = client.post(
        "/api/auth/login",
        json={"email": "demo@skillcurrent.dev", "password": "DemoTest123"},
    )
    assert login.status_code == 200
    token = login.json()["access_token"]
    refresh_cookie = login.cookies.get(auth_router.REFRESH_COOKIE_NAME)
    headers = {"Authorization": f"Bearer {token}"}

    response = client.post(
        "/api/auth/password",
        json={"current_password": "DemoTest123", "new_password": "NewPass1234"},
        headers=headers,
    )
    assert response.status_code == 200
    # Old access token and refresh cookie are both revoked.
    assert client.get("/api/auth/me", headers=headers).status_code == 401
    assert (
        client.post("/api/auth/refresh", cookies={auth_router.REFRESH_COOKIE_NAME: refresh_cookie}).status_code == 401
    )
