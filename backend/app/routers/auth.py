"""Authentication and profile endpoints."""
from __future__ import annotations

import logging
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from .. import config
from ..database import get_db
from ..deps import get_current_user
from ..models import RefreshToken, Skill, SkillProgressEvent, User, UserSkill
from ..nlp.taxonomy import ROLES
from ..rate_limit import login_limiter, otp_limiter, register_limiter
from ..schemas import (
    AuthConfigOut,
    LoginRequest,
    OtpSendRequest,
    OtpVerifyRequest,
    PasswordChange,
    ProfileUpdate,
    RegisterRequest,
    SupabaseSessionRequest,
    TokenOut,
    UserOut,
    UserSkillIn,
    UserSkillOut,
)
from ..security import (
    create_access_token,
    generate_refresh_token,
    hash_password,
    hash_refresh_token,
    password_problems,
    verify_password,
)
from ..services.supabase_auth import (
    SupabaseAuthError,
    get_supabase_user,
    send_email_otp,
    verify_email_otp,
)

logger = logging.getLogger("skillcurrent.auth")
router = APIRouter(tags=["auth"])

REFRESH_COOKIE_NAME = "skillcurrent_refresh"
REFRESH_COOKIE_PATH = "/api/auth"
SESSION_HINT_COOKIE_NAME = "skillcurrent_has_session"
SESSION_HINT_COOKIE_PATH = "/"


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _set_refresh_cookie(response: Response, raw_token: str) -> None:
    max_age = config.REFRESH_TOKEN_DAYS * 86400
    expires = _utcnow() + timedelta(seconds=max_age)
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=raw_token,
        httponly=True,
        secure=config.COOKIE_SECURE,
        samesite=config.COOKIE_SAMESITE,
        path=REFRESH_COOKIE_PATH,
        max_age=max_age,
        expires=expires,
    )
    # Non-sensitive indicator cookie (value is always "1") so the SPA knows
    # whether an HttpOnly refresh cookie exists before calling /api/auth/refresh.
    response.set_cookie(
        key=SESSION_HINT_COOKIE_NAME,
        value="1",
        httponly=False,
        secure=config.COOKIE_SECURE,
        samesite=config.COOKIE_SAMESITE,
        path=SESSION_HINT_COOKIE_PATH,
        max_age=max_age,
        expires=expires,
    )


def _clear_refresh_cookie(response: Response) -> None:
    response.delete_cookie(
        key=REFRESH_COOKIE_NAME,
        httponly=True,
        secure=config.COOKIE_SECURE,
        samesite=config.COOKIE_SAMESITE,
        path=REFRESH_COOKIE_PATH,
    )
    response.delete_cookie(
        key=SESSION_HINT_COOKIE_NAME,
        httponly=False,
        secure=config.COOKIE_SECURE,
        samesite=config.COOKIE_SAMESITE,
        path=SESSION_HINT_COOKIE_PATH,
    )


def _auth_error_response(
    detail: str,
    *,
    status_code: int = status.HTTP_401_UNAUTHORIZED,
    clear_cookie: bool = True,
) -> JSONResponse:
    """Return an error JSONResponse so Set-Cookie deletions are never dropped by HTTPException."""
    err = JSONResponse(status_code=status_code, content={"detail": detail})
    if clear_cookie:
        _clear_refresh_cookie(err)
    return err


def _revoke_user_refresh_tokens(db: Session, user_id: int, reason: str = "password_change") -> None:
    db.execute(
        update(RefreshToken)
        .where(RefreshToken.user_id == user_id, RefreshToken.revoked.is_(False))
        .values(revoked=True, revoked_at=_utcnow(), revoked_reason=reason)
    )


def _issue_session(db: Session, response: Response, user: User) -> TokenOut:
    raw_refresh, token_hash = generate_refresh_token()
    access_token = create_access_token(user.id, user.email, user.role, user.token_version)
    expires_at = _utcnow() + timedelta(days=config.REFRESH_TOKEN_DAYS)
    db.add(RefreshToken(user_id=user.id, token_hash=token_hash, expires_at=expires_at, revoked=False))
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise
    _set_refresh_cookie(response, raw_refresh)
    return TokenOut(access_token=access_token, user=UserOut.model_validate(user))


def _is_expired(dt: datetime) -> bool:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt <= _utcnow()


@router.get("/auth/config", response_model=AuthConfigOut)
def auth_config() -> AuthConfigOut:
    """Expose non-secret auth capabilities and public publishable key for the UI."""
    return AuthConfigOut(
        otp_enabled=config.SUPABASE_OTP_ENABLED,
        otp_required=config.SUPABASE_OTP_REQUIRED,
        provider="supabase" if config.SUPABASE_OTP_ENABLED else None,
        supabase_url=config.SUPABASE_URL or None,
        supabase_publishable_key=config.SUPABASE_PUBLISHABLE_KEY or None,
    )


@router.post("/auth/supabase/session", response_model=TokenOut)
def exchange_supabase_session(
    request: Request,
    response: Response,
    payload: SupabaseSessionRequest,
    db: Session = Depends(get_db),
) -> TokenOut:
    """Verify a Supabase Auth session server-side and issue a SkillCurrent session."""
    login_limiter.check_limit(request)
    if not config.SUPABASE_OTP_ENABLED:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase Auth is not configured on this server.",
        )
    try:
        sb_user = get_supabase_user(payload.access_token)
    except SupabaseAuthError as exc:
        if exc.status_code == 401:
            login_limiter.record(request)
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    login_limiter.reset(request)
    email = str(sb_user["email"]).strip().lower()
    email_confirmed = bool(sb_user.get("email_confirmed_at"))
    if config.SUPABASE_OTP_REQUIRED and not email_confirmed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Please verify your email with the OTP code before signing in.",
        )

    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        # Never read authorization roles from Supabase user_metadata (it is user-editable).
        meta = sb_user.get("user_metadata") if isinstance(sb_user.get("user_metadata"), dict) else {}
        raw_name = (payload.name or meta.get("name") or email.split("@")[0]).strip()
        exp = payload.experience_level if payload.experience_level in {"intern", "entry", "mid", "senior", "lead"} else "entry"
        user = User(
            name=raw_name[:120] or "Student",
            email=email,
            password_hash=hash_password(secrets.token_urlsafe(32)),
            role="student",
            email_verified=email_confirmed,
            experience_level=exp,
            preferred_role=payload.preferred_role,
            preferred_location=payload.preferred_location,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    elif email_confirmed and not user.email_verified:
        user.email_verified = True
        db.add(user)

    return _issue_session(db, response, user)


@router.get("/auth/register-options")
def register_options() -> dict:
    """Public role list for the registration form (no listing data is exposed)."""
    return {"roles": list(ROLES)}


@router.post("/auth/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
def register(
    request: Request,
    response: Response,
    payload: RegisterRequest,
    db: Session = Depends(get_db),
) -> TokenOut:
    register_limiter.check(request)
    problems = password_problems(payload.password)
    if problems:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=" ".join(problems))
    email = payload.email.strip().lower()
    existing = db.scalar(select(User).where(User.email == email))
    if existing is not None:
        logger.info("register_failed reason=email_exists")
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email already exists")

    require_otp = config.SUPABASE_OTP_ENABLED and config.SUPABASE_OTP_REQUIRED
    user = User(
        name=payload.name.strip(),
        email=email,
        password_hash=hash_password(payload.password),
        role="student",
        email_verified=not require_otp,
        experience_level=payload.experience_level or "entry",
        preferred_role=payload.preferred_role,
        preferred_location=payload.preferred_location,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    logger.info("register_ok user_id=%s require_otp=%s db=%s", user.id, require_otp, db.bind.dialect.name if db.bind is not None else "unknown")

    if require_otp:
        try:
            send_email_otp(email)
            otp_sent = True
        except SupabaseAuthError as exc:
            # Keep the unverified account so the user can retry sending OTP without re-entering details.
            raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
        return TokenOut(
            access_token="",
            user=UserOut.model_validate(user),
            requires_otp=True,
            otp_sent=otp_sent,
        )

    return _issue_session(db, response, user)


@router.post("/auth/login", response_model=TokenOut)
def login(
    request: Request,
    response: Response,
    payload: LoginRequest,
    db: Session = Depends(get_db),
) -> TokenOut:
    login_limiter.check_limit(request)
    email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        login_limiter.record(request)
        logger.info("login_failed reason=user_not_found db=%s", db.bind.dialect.name if db.bind is not None else "unknown")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect email or password")
    if not verify_password(payload.password, user.password_hash):
        login_limiter.record(request)
        logger.info("login_failed reason=bad_password user_id=%s", user.id)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect email or password")
    login_limiter.reset(request)

    if config.SUPABASE_OTP_ENABLED and config.SUPABASE_OTP_REQUIRED and not user.email_verified:
        logger.info("login_failed reason=email_unverified user_id=%s", user.id)
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Please verify your email with the OTP code before signing in.",
        )

    logger.info("login_ok user_id=%s db=%s", user.id, db.bind.dialect.name if db.bind is not None else "unknown")
    return _issue_session(db, response, user)


@router.post("/auth/refresh", response_model=TokenOut)
def refresh_session(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> TokenOut | Response:
    """Atomically rotate the HttpOnly refresh cookie and return a fresh access token."""
    raw_token = request.cookies.get(REFRESH_COOKIE_NAME)
    if not raw_token:
        logger.info("refresh_failed reason=missing_cookie")
        return _auth_error_response("Refresh session missing", clear_cookie=True)

    token_hash = hash_refresh_token(raw_token)
    record = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == token_hash))
    if record is None:
        logger.warning(
            "refresh_failed reason=token_not_found db=%s",
            db.bind.dialect.name if db.bind is not None else "unknown",
        )
        return _auth_error_response("Refresh session expired or revoked", clear_cookie=True)
    if record.revoked:
        logger.info(
            "refresh_failed reason=token_revoked revoked_reason=%s user_id=%s",
            record.revoked_reason or "unknown",
            record.user_id,
        )
        # Do not delete the cookie when a stale rotated token arrives; a concurrent request may have already set the new cookie.
        return _auth_error_response(
            "Refresh session expired or revoked",
            clear_cookie=record.revoked_reason != "rotated",
        )
    now = _utcnow()
    if _is_expired(record.expires_at):
        record.revoked = True
        record.revoked_at = now
        record.revoked_reason = "expired"
        db.commit()
        logger.info("refresh_failed reason=token_expired user_id=%s", record.user_id)
        return _auth_error_response("Refresh session expired or revoked", clear_cookie=True)

    user = db.get(User, record.user_id)
    if user is None:
        record.revoked = True
        record.revoked_at = now
        record.revoked_reason = "user_missing"
        db.commit()
        logger.warning("refresh_failed reason=user_not_found user_id=%s", record.user_id)
        return _auth_error_response("User not found", clear_cookie=True)
    if config.SUPABASE_OTP_ENABLED and config.SUPABASE_OTP_REQUIRED and not user.email_verified:
        record.revoked = True
        record.revoked_at = now
        record.revoked_reason = "unverified"
        db.commit()
        logger.info("refresh_failed reason=email_unverified user_id=%s", user.id)
        return _auth_error_response(
            "Please verify your email with the OTP code before signing in.",
            status_code=status.HTTP_403_FORBIDDEN,
            clear_cookie=True,
        )

    # Prepare the replacement token and access JWT before revoking the old row, all in one transaction.
    new_raw_refresh, new_token_hash = generate_refresh_token()
    access_token = create_access_token(user.id, user.email, user.role, user.token_version)
    new_record = RefreshToken(
        user_id=user.id,
        token_hash=new_token_hash,
        expires_at=now + timedelta(days=config.REFRESH_TOKEN_DAYS),
        revoked=False,
    )
    try:
        db.add(new_record)
        db.flush()
        claimed = db.execute(
            update(RefreshToken)
            .where(RefreshToken.id == record.id, RefreshToken.revoked.is_(False))
            .values(
                revoked=True,
                revoked_at=now,
                revoked_reason="rotated",
                replaced_by_id=new_record.id,
            )
        )
        if claimed.rowcount != 1:
            db.rollback()
            logger.info("refresh_failed reason=concurrent_rotation user_id=%s", user.id)
            return _auth_error_response("Refresh session expired or revoked", clear_cookie=False)
        db.commit()
    except Exception:
        db.rollback()
        raise

    logger.info("refresh_ok user_id=%s", user.id)
    _set_refresh_cookie(response, new_raw_refresh)
    return TokenOut(access_token=access_token, user=UserOut.model_validate(user))


@router.post("/auth/logout")
def logout(
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> dict:
    """Revoke the active refresh token cookie and clear it from the browser."""
    raw_token = request.cookies.get(REFRESH_COOKIE_NAME)
    if raw_token:
        token_hash = hash_refresh_token(raw_token)
        record = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == token_hash))
        if record is not None and not record.revoked:
            record.revoked = True
            record.revoked_at = _utcnow()
            record.revoked_reason = "logout"
            db.commit()
            logger.info("logout_ok user_id=%s", record.user_id)
    else:
        logger.info("logout_ok reason=no_cookie")
    _clear_refresh_cookie(response)
    return {"status": "signed out"}


@router.post("/auth/otp/send")
def otp_send(request: Request, payload: OtpSendRequest) -> dict:
    """Send a Supabase email OTP code for verification."""
    otp_limiter.check(request)
    if not config.SUPABASE_OTP_ENABLED:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase OTP verification is not configured on this server.",
        )
    email = payload.email.strip().lower()
    try:
        send_email_otp(email)
    except SupabaseAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    return {"status": "sent", "email": email}


@router.post("/auth/otp/verify", response_model=TokenOut)
def otp_verify(
    request: Request,
    response: Response,
    payload: OtpVerifyRequest,
    db: Session = Depends(get_db),
) -> TokenOut:
    """Verify a Supabase email OTP code, mark the account verified, and issue a session."""
    otp_limiter.check(request)
    if not config.SUPABASE_OTP_ENABLED:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase OTP verification is not configured on this server.",
        )
    email = payload.email.strip().lower()
    try:
        verify_email_otp(email, payload.token)
    except SupabaseAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    user = db.scalar(select(User).where(User.email == email))
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No SkillCurrent account found for this email. Please create an account first.",
        )
    user.email_verified = True
    db.add(user)
    return _issue_session(db, response, user)


@router.get("/auth/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)) -> UserOut:
    return UserOut.model_validate(user)


@router.patch("/auth/me", response_model=UserOut)
def update_profile(
    payload: ProfileUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserOut:
    data = payload.model_dump(exclude_unset=True)
    if "experience_level" in data and data["experience_level"] not in {"intern", "entry", "mid", "senior", "lead"}:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid experience level")
    for key, value in data.items():
        setattr(user, key, value)
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)


@router.post("/auth/password")
def change_password(
    response: Response,
    payload: PasswordChange,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect")
    problems = password_problems(payload.new_password)
    if problems:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=" ".join(problems))
    user.password_hash = hash_password(payload.new_password)
    user.token_version = (user.token_version or 0) + 1
    _revoke_user_refresh_tokens(db, user.id)
    db.commit()
    logger.info("password_changed_sessions_revoked user_id=%s", user.id)
    _clear_refresh_cookie(response)
    return {"status": "password updated"}


def _skill_payload(db: Session, user_id: int) -> list[UserSkillOut]:
    rows = db.execute(
        select(UserSkill, Skill).join(Skill, Skill.id == UserSkill.skill_id)
        .where(UserSkill.user_id == user_id).order_by(Skill.canonical_name)
    ).all()
    return [
        UserSkillOut(
            id=us.id,
            skill_id=skill.id,
            skill_name=skill.canonical_name,
            category=skill.category,
            proficiency=us.proficiency,
        )
        for us, skill in rows
    ]


@router.get("/profile/skills", response_model=list[UserSkillOut])
def list_user_skills(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _skill_payload(db, user.id)


@router.post("/profile/skills", response_model=list[UserSkillOut], status_code=status.HTTP_201_CREATED)
def add_user_skill(
    payload: UserSkillIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    skill = db.get(Skill, payload.skill_id)
    if skill is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill not found")
    if payload.proficiency not in {"beginner", "intermediate", "advanced", "expert"}:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid proficiency level")
    existing = db.scalar(select(UserSkill).where(UserSkill.user_id == user.id, UserSkill.skill_id == skill.id))
    if existing is None:
        db.add(UserSkill(user_id=user.id, skill_id=skill.id, proficiency=payload.proficiency))
        db.add(
            SkillProgressEvent(
                user_id=user.id,
                skill_id=skill.id,
                skill_name=skill.canonical_name,
                event_type="skill_added",
                detail=f"Added as {payload.proficiency}",
            )
        )
    else:
        prev = existing.proficiency
        existing.proficiency = payload.proficiency
        if prev != payload.proficiency:
            db.add(
                SkillProgressEvent(
                    user_id=user.id,
                    skill_id=skill.id,
                    skill_name=skill.canonical_name,
                    event_type="skill_updated",
                    detail=f"{prev} → {payload.proficiency}",
                )
            )
    db.commit()
    return _skill_payload(db, user.id)


@router.patch("/profile/skills/{skill_id}", response_model=list[UserSkillOut])
def update_user_skill(
    skill_id: int,
    payload: UserSkillIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.proficiency not in {"beginner", "intermediate", "advanced", "expert"}:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Invalid proficiency level")
    row = db.scalar(select(UserSkill).where(UserSkill.user_id == user.id, UserSkill.skill_id == skill_id))
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill is not in your profile")
    prev = row.proficiency
    row.proficiency = payload.proficiency
    if prev != payload.proficiency:
        skill = db.get(Skill, skill_id)
        db.add(
            SkillProgressEvent(
                user_id=user.id,
                skill_id=skill_id,
                skill_name=skill.canonical_name if skill else f"Skill #{skill_id}",
                event_type="skill_updated",
                detail=f"{prev} → {payload.proficiency}",
            )
        )
    db.commit()
    return _skill_payload(db, user.id)


@router.delete("/profile/skills/{skill_id}", response_model=list[UserSkillOut])
def remove_user_skill(
    skill_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = db.scalar(select(UserSkill).where(UserSkill.user_id == user.id, UserSkill.skill_id == skill_id))
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill is not in your profile")
    skill = db.get(Skill, skill_id)
    db.add(
        SkillProgressEvent(
            user_id=user.id,
            skill_id=None,
            skill_name=skill.canonical_name if skill else f"Skill #{skill_id}",
            event_type="skill_removed",
            detail=f"Removed ({row.proficiency})",
        )
    )
    db.delete(row)
    db.commit()
    return _skill_payload(db, user.id)
