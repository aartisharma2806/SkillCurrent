"""Shared FastAPI dependencies."""
from __future__ import annotations

import logging

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from . import config
from .database import get_db
from .models import User
from .security import decode_token

logger = logging.getLogger("skillcurrent.auth")
bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    """Resolve the signed-in user from the bearer token."""
    if credentials is None:
        logger.info("auth_reject reason=missing_bearer")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
    try:
        payload = decode_token(credentials.credentials)
    except jwt.ExpiredSignatureError:
        logger.info("auth_reject reason=expired_jwt")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token") from None
    except jwt.PyJWTError:
        logger.info("auth_reject reason=invalid_jwt")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token") from None
    if payload.get("type") != "access":
        logger.info("auth_reject reason=invalid_token_type")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")
    try:
        user_id = int(payload["sub"])
    except (KeyError, TypeError, ValueError):
        logger.info("auth_reject reason=invalid_subject")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token") from None
    user = db.get(User, user_id)
    if user is None:
        logger.warning(
            "auth_reject reason=user_not_found user_id=%s db=%s",
            user_id,
            db.bind.dialect.name if db.bind is not None else "unknown",
        )
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    if int(payload.get("token_version", 0)) != int(user.token_version or 0):
        logger.info("auth_reject reason=token_version_mismatch user_id=%s", user.id)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token has been revoked")
    if config.SUPABASE_OTP_ENABLED and config.SUPABASE_OTP_REQUIRED and not user.email_verified:
        logger.info("auth_reject reason=email_unverified user_id=%s", user.id)
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Email verification is required to access this resource.",
        )
    return user


def get_optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User | None:
    """Resolve the signed-in user when a valid bearer token is supplied, otherwise return None."""
    if credentials is None:
        return None
    try:
        payload = decode_token(credentials.credentials)
    except jwt.PyJWTError:
        return None
    if payload.get("type") != "access":
        return None
    try:
        user_id = int(payload["sub"])
    except (KeyError, TypeError, ValueError):
        return None
    user = db.get(User, user_id)
    if user is None:
        return None
    if int(payload.get("token_version", 0)) != int(user.token_version or 0):
        return None
    if config.SUPABASE_OTP_ENABLED and config.SUPABASE_OTP_REQUIRED and not user.email_verified:
        return None
    return user


def require_admin(user: User = Depends(get_current_user)) -> User:
    """Allow only analyst/admin accounts to run data management actions."""
    if user.role not in {"admin", "analyst"}:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Analyst or admin role required")
    return user
