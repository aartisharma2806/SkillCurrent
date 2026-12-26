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
    assert reg.cookies.get(auth_router.SESSION_HINT_COOKIE_NAME) == "1"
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

    # Reusing the old rotated refresh token is rejected without clearing the newer rotated cookie.
    reuse = client.post("/api/auth/refresh", cookies={auth_router.REFRESH_COOKIE_NAME: first_cookie})
    assert reuse.status_code == 401
    assert "max-age=0" not in reuse.headers.get("set-cookie", "").lower()

    # Logout revokes the active refresh token and explicitly clears the cookie.
    out = client.post("/api/auth/logout", cookies={auth_router.REFRESH_COOKIE_NAME: second_cookie})
    assert out.status_code == 200
    assert "max-age=0" in out.headers.get("set-cookie", "").lower()
    after_logout = client.post("/api/auth/refresh", cookies={auth_router.REFRESH_COOKIE_NAME: second_cookie})
    assert after_logout.status_code == 401
    assert "max-age=0" in after_logout.headers.get("set-cookie", "").lower()


def test_refresh_cookie_attributes_audit_fields_and_expiry(client):
    from sqlalchemy import select
    from app.database import SessionLocal
    from app.models import RefreshToken
    from app.security import hash_refresh_token

    reg = client.post(
        "/api/auth/register",
        json={
            "name": "Audit Tester",
            "email": "audit.user@example.com",
            "password": "Password123",
            "experience_level": "entry",
        },
    )
    assert reg.status_code == 201, reg.text
    first_cookie = reg.cookies.get(auth_router.REFRESH_COOKIE_NAME)
    assert first_cookie
    cookie_hdr = reg.headers.get("set-cookie", "")
    assert "HttpOnly" in cookie_hdr
    assert "Path=/api/auth" in cookie_hdr
    assert "expires=" in cookie_hdr.lower()
    assert f"Max-Age={config.REFRESH_TOKEN_DAYS * 86400}" in cookie_hdr

    # Rotate once and verify audit fields link old row -> new row.
    rotated = client.post("/api/auth/refresh", cookies={auth_router.REFRESH_COOKIE_NAME: first_cookie})
    assert rotated.status_code == 200
    second_cookie = rotated.cookies.get(auth_router.REFRESH_COOKIE_NAME)
    assert second_cookie and second_cookie != first_cookie

    db = SessionLocal()
    try:
        old_row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(first_cookie)))
        new_row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(second_cookie)))
        assert old_row is not None and new_row is not None
        assert old_row.revoked is True
        assert old_row.revoked_reason == "rotated"
        assert old_row.revoked_at is not None
        assert old_row.replaced_by_id == new_row.id
        assert new_row.revoked is False

        # Force-expire the active row and verify /api/auth/refresh rejects and clears cookie.
        new_row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=5)
        db.commit()
    finally:
        db.close()

    expired = client.post("/api/auth/refresh", cookies={auth_router.REFRESH_COOKIE_NAME: second_cookie})
    assert expired.status_code == 401
    assert "max-age=0" in expired.headers.get("set-cookie", "").lower()

    db = SessionLocal()
    try:
        expired_row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_refresh_token(second_cookie)))
        assert expired_row is not None
        assert expired_row.revoked is True
        assert expired_row.revoked_reason == "expired"
    finally:
        db.close()


def test_malformed_jwt_returns_401_not_500(client):
    wrong_type = jwt.encode(
        {
            "sub": "1",
            "type": "refresh",
            "exp": datetime.now(timezone.utc) + timedelta(minutes=10),
        },
        config.SECRET_KEY,
        algorithm=config.JWT_ALGORITHM,
    )
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {wrong_type}"}).status_code == 401

    bad_sub = jwt.encode(
        {
            "sub": "not-an-integer",
            "type": "access",
            "exp": datetime.now(timezone.utc) + timedelta(minutes=10),
        },
        config.SECRET_KEY,
        algorithm=config.JWT_ALGORITHM,
    )
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {bad_sub}"}).status_code == 401


def test_database_url_parsing_pooler_tuning_and_prod_sqlite_guard(monkeypatch):
    from app.database import build_engine_kwargs, parse_database_url, safe_db_error_summary

    sa_url, meta = parse_database_url(
        "postgresql://postgres.abcdefghijkl:p[a]s@s:w#o?r/d@aws-0-eu-west-1.pooler.supabase.com:5432/postgres"
    )
    assert meta["connection_mode"] == "supabase-session-pooler"
    assert meta["username_has_project_ref_suffix"] is True
    assert sa_url.password == "p[a]s@s:w#o?r/d"
    kwargs_sess = build_engine_kwargs(meta, serverless=True)
    assert kwargs_sess["connect_args"]["sslmode"] == "require"
    assert kwargs_sess["pool_size"] == 2

    # Explicit verify-full must never be silently downgraded.
    _, meta_vf = parse_database_url(
        "postgres://postgres.abcdefghijkl:secretpass@aws-0-eu-west-1.pooler.supabase.com:6543/postgres?sslmode=verify-full"
    )
    assert meta_vf["connection_mode"] == "supabase-transaction-pooler"
    kwargs_tx = build_engine_kwargs(meta_vf, serverless=True)
    assert "sslmode" not in kwargs_tx["connect_args"]
    assert kwargs_tx["connect_args"]["prepare_threshold"] is None

    with pytest.raises(RuntimeError, match="placeholder"):
        parse_database_url("postgresql://postgres:[YOUR-PASSWORD]@db.example.supabase.co:5432/postgres")

    # Secret redaction check
    err = RuntimeError('password authentication failed for user "postgres.abcdefghijkl" with p[a]s@s:w#o?r/d')
    summary = safe_db_error_summary(
        err,
        "postgresql://postgres.abcdefghijkl:p[a]s@s:w#o?r/d@aws-0-eu-west-1.pooler.supabase.com:5432/postgres",
    )
    assert summary["category"] == "authentication"
    assert "abcdefghijkl" not in summary["message"]
    assert "p[a]s@s" not in summary["message"]

    # Production fail-fast guard refuses SQLite.
    monkeypatch.setattr(config, "ENVIRONMENT", "production")
    monkeypatch.setattr(config, "SECRET_KEY", "x" * 40)
    monkeypatch.setattr(config, "CORS_ORIGINS", ["https://skillcurrentt.vercel.app"])
    monkeypatch.setattr(config, "ADMIN_PASSWORD", "StrongAdminPass123!")
    monkeypatch.setattr(config, "SEED_DEMO_ACCOUNT", False)
    monkeypatch.setattr(config, "DATABASE_URL", "sqlite:///tmp/prod.db")
    with pytest.raises(RuntimeError, match="SQLite"):
        config.validate_secret_key()


def test_migrate_students_idempotent_excludes_admin_and_refresh_tokens(tmp_path):
    import sys
    from pathlib import Path
    from sqlalchemy import create_engine, select
    from sqlalchemy.orm import sessionmaker

    scripts_dir = str(Path(__file__).resolve().parents[1] / "scripts")
    if scripts_dir not in sys.path:
        sys.path.insert(0, scripts_dir)
    from migrate_students import migrate_students
    from app.database import Base
    from app.models import CareerTarget, RefreshToken, Skill, User, UserSkill
    from app.security import hash_password, verify_password

    src_engine = create_engine(f"sqlite:///{(tmp_path / 'src.db').as_posix()}")
    dst_engine = create_engine(f"sqlite:///{(tmp_path / 'dst.db').as_posix()}")
    Base.metadata.create_all(bind=src_engine)
    Base.metadata.create_all(bind=dst_engine)
    Src = sessionmaker(bind=src_engine)
    Dst = sessionmaker(bind=dst_engine)

    with Src() as sdb, Dst() as ddb:
        py_src = Skill(canonical_name="Python", category="Programming Languages", difficulty=2)
        sql_src = Skill(canonical_name="SQL", category="Databases", difficulty=2)
        # Intentionally insert destination skills in reverse order to prove canonical_name remapping.
        sql_dst = Skill(canonical_name="SQL", category="Databases", difficulty=2)
        py_dst = Skill(canonical_name="Python", category="Programming Languages", difficulty=2)
        sdb.add_all([py_src, sql_src])
        ddb.add_all([sql_dst, py_dst])
        sdb.flush()
        ddb.flush()

        admin_u = User(name="Admin", email="admin@skillcurrent.dev", password_hash=hash_password("AdminPass123"), role="admin")
        student_u = User(name="Student One", email="student.one@example.com", password_hash=hash_password("StudentPass123"), role="student")
        existing_u = User(name="Existing Prod", email="existing@example.com", password_hash=hash_password("ProdPass123"), role="student")
        existing_src = User(name="Old Local", email="existing@example.com", password_hash=hash_password("LocalPass123"), role="student")
        sdb.add_all([admin_u, student_u, existing_src])
        ddb.add(existing_u)
        sdb.flush()
        ddb.flush()

        sdb.add(UserSkill(user_id=student_u.id, skill_id=py_src.id, proficiency="intermediate"))
        sdb.add(CareerTarget(user_id=student_u.id, role_name="Backend Developer"))
        sdb.add(RefreshToken(user_id=student_u.id, token_hash="a" * 64, expires_at=datetime.now(timezone.utc) + timedelta(days=30), revoked=False))
        sdb.commit()
        ddb.commit()

        dry = migrate_students(sdb, ddb, dry_run=True, include_demo=True)
        assert dry["excluded_admin"] == 1
        assert dry["users_inserted"] == 1
        assert dry["users_skipped_existing"] == 1
        assert dry["refresh_tokens_copied"] == 0
        assert ddb.scalar(select(User).where(User.email == "student.one@example.com")) is None

        run1 = migrate_students(sdb, ddb, dry_run=False, include_demo=True)
        assert run1["users_inserted"] == 1
        assert run1["users_skipped_existing"] == 1
        assert run1["user_skills_inserted"] == 1
        assert run1["career_targets_inserted"] == 1
        assert run1["refresh_tokens_copied"] == 0
        assert ddb.scalar(select(User).where(User.email == "admin@skillcurrent.dev")) is None
        migrated = ddb.scalar(select(User).where(User.email == "student.one@example.com"))
        assert migrated is not None and verify_password("StudentPass123", migrated.password_hash)
        # Existing prod password was NOT overwritten by local copy.
        prod_existing = ddb.scalar(select(User).where(User.email == "existing@example.com"))
        assert verify_password("ProdPass123", prod_existing.password_hash)
        # Skill ID remapped by canonical name ("Python" -> py_dst.id, not py_src.id).
        us_dst = ddb.scalar(select(UserSkill).where(UserSkill.user_id == migrated.id))
        assert us_dst.skill_id == py_dst.id
        assert ddb.scalars(select(RefreshToken)).all() == []

        # Second run is strictly idempotent.
        run2 = migrate_students(sdb, ddb, dry_run=False, include_demo=True)
        assert run2["users_inserted"] == 0
        assert run2["user_skills_inserted"] == 0
        assert run2["career_targets_inserted"] == 0

    src_engine.dispose()
    dst_engine.dispose()


def test_refresh_cookie_long_lived_and_multi_rotation(client):
    assert config.REFRESH_TOKEN_DAYS >= 365
    reg = client.post(
        "/api/auth/register",
        json={
            "name": "Long Session Tester",
            "email": "longsession.user@example.com",
            "password": "Password123",
            "experience_level": "entry",
        },
    )
    assert reg.status_code == 201, reg.text
    set_cookie_hdr = reg.headers.get("set-cookie", "")
    assert f"Max-Age={config.REFRESH_TOKEN_DAYS * 86400}" in set_cookie_hdr

    active_cookie = reg.cookies.get(auth_router.REFRESH_COOKIE_NAME)
    assert active_cookie
    for _ in range(4):
        step = client.post("/api/auth/refresh", cookies={auth_router.REFRESH_COOKIE_NAME: active_cookie})
        assert step.status_code == 200, step.text
        next_cookie = step.cookies.get(auth_router.REFRESH_COOKIE_NAME)
        assert next_cookie and next_cookie != active_cookie
        active_cookie = next_cookie
        me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {step.json()['access_token']}"})
        assert me.status_code == 200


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

    # Even a valid JWT for an unverified user is blocked by protected backend routes.
    unverified_token = jwt.encode(
        {
            "sub": str(reg.json()["user"]["id"]),
            "email": "otp.student@example.com",
            "role": "student",
            "type": "access",
            "token_version": 0,
            "iat": datetime.now(timezone.utc),
            "exp": datetime.now(timezone.utc) + timedelta(minutes=30),
        },
        config.SECRET_KEY,
        algorithm=config.JWT_ALGORITHM,
    )
    assert client.get("/api/auth/me", headers={"Authorization": f"Bearer {unverified_token}"}).status_code == 403
    assert (
        client.get("/api/profile/skills", headers={"Authorization": f"Bearer {unverified_token}"}).status_code == 403
    )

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
    monkeypatch.setattr(supabase_auth, "SUPABASE_ANON_KEY", "sb_publishable_test_key")

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["apikey"] == "sb_publishable_test_key"
        if request.url.path == "/auth/v1/otp":
            return httpx.Response(200, json={})
        if request.url.path == "/auth/v1/verify":
            return httpx.Response(200, json={"access_token": "sb-token"})
        if request.url.path == "/auth/v1/user":
            assert request.headers["authorization"] == "Bearer sb-token"
            return httpx.Response(
                200,
                json={
                    "id": "uuid-1",
                    "email": "verified@example.com",
                    "email_confirmed_at": "2026-12-23T00:00:00Z",
                    "user_metadata": {"role": "admin", "name": "Verified User"},
                },
            )
        return httpx.Response(404, json={"msg": "not found"})

    mock_client = httpx.Client(transport=httpx.MockTransport(handler))
    supabase_auth.send_email_otp("user@example.com", client=mock_client)
    result = supabase_auth.verify_email_otp("user@example.com", "123456", client=mock_client)
    assert result["access_token"] == "sb-token"
    sb_user = supabase_auth.get_supabase_user("sb-token", client=mock_client)
    assert sb_user["email"] == "verified@example.com"


def test_supabase_session_exchange_ignores_user_metadata_role(client, monkeypatch):
    monkeypatch.setattr(config, "SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setattr(config, "SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test_key")
    monkeypatch.setattr(config, "SUPABASE_OTP_ENABLED", True)
    monkeypatch.setattr(config, "SUPABASE_OTP_REQUIRED", True)

    def fake_get_user(token: str) -> dict:
        if token == "unconfirmed-token-value":
            return {"email": "pending@example.com", "email_confirmed_at": None}
        return {
            "email": "sb.student@example.com",
            "email_confirmed_at": "2026-12-23T12:00:00Z",
            "user_metadata": {"role": "admin", "name": "SB Student"},
        }

    monkeypatch.setattr(auth_router, "get_supabase_user", fake_get_user)

    unconfirmed = client.post("/api/auth/supabase/session", json={"access_token": "unconfirmed-token-value"})
    assert unconfirmed.status_code == 403

    exchanged = client.post("/api/auth/supabase/session", json={"access_token": "valid-supabase-access-token"})
    assert exchanged.status_code == 200, exchanged.text
    body = exchanged.json()
    assert body["user"]["email"] == "sb.student@example.com"
    assert body["user"]["role"] == "student"  # Never trusts user_metadata.role
    assert body["user"]["email_verified"] is True
    assert exchanged.cookies.get(auth_router.REFRESH_COOKIE_NAME)

    cfg = client.get("/api/auth/config")
    assert cfg.status_code == 200
    assert cfg.json()["supabase_url"] == "https://example.supabase.co"
    assert cfg.json()["supabase_publishable_key"] == "sb_publishable_test_key"


def test_supabase_rejects_secret_key(monkeypatch):
    monkeypatch.setattr(supabase_auth, "SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setattr(supabase_auth, "SUPABASE_ANON_KEY", "sb_secret_should_never_be_used")
    with pytest.raises(supabase_auth.SupabaseAuthError):
        supabase_auth.get_supabase_user("some-token-value")


def test_token_revoked_after_password_change(client):
    reg = client.post(
        "/api/auth/register",
        json={
            "name": "Password Tester",
            "email": "pwchange.user@example.com",
            "password": "OldPassword123",
            "experience_level": "entry",
        },
    )
    assert reg.status_code == 201, reg.text
    token = reg.json()["access_token"]
    refresh_cookie = reg.cookies.get(auth_router.REFRESH_COOKIE_NAME)
    headers = {"Authorization": f"Bearer {token}"}

    response = client.post(
        "/api/auth/password",
        json={"current_password": "OldPassword123", "new_password": "NewPass1234"},
        headers=headers,
    )
    assert response.status_code == 200
    # Old access token and refresh cookie are both revoked.
    assert client.get("/api/auth/me", headers=headers).status_code == 401
    assert (
        client.post("/api/auth/refresh", cookies={auth_router.REFRESH_COOKIE_NAME: refresh_cookie}).status_code == 401
    )
