"""Password hashing and JWT helpers (stdlib + PyJWT, no external auth service)."""
from __future__ import annotations

import base64
import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone

import jwt

from .config import ACCESS_TOKEN_MINUTES, JWT_ALGORITHM, SECRET_KEY

_SCRYPT_N = 2**15
_SCRYPT_R = 8
_SCRYPT_P = 1


def hash_password(password: str) -> str:
    """Hash a password with scrypt and a random salt."""
    salt = os.urandom(16)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=_SCRYPT_N, r=_SCRYPT_R, p=_SCRYPT_P,
                           dklen=32, maxmem=128 * 1024 * 1024)
    return "scrypt${}${}${}".format(
        base64.b64encode(salt).decode(), _SCRYPT_N, base64.b64encode(digest).decode()
    )


def verify_password(password: str, stored: str) -> bool:
    """Check a password against a stored scrypt hash."""
    try:
        scheme, salt_b64, n_str, digest_b64 = stored.split("$")
        if scheme != "scrypt":
            return False
        salt = base64.b64decode(salt_b64)
        expected = base64.b64decode(digest_b64)
        actual = hashlib.scrypt(
            password.encode("utf-8"), salt=salt, n=int(n_str), r=_SCRYPT_R, p=_SCRYPT_P,
            dklen=len(expected), maxmem=128 * 1024 * 1024,
        )
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def create_access_token(user_id: int, email: str, role: str, token_version: int = 0) -> str:
    """Create a signed JWT access token."""
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "email": email,
        "role": role,
        "type": "access",
        "token_version": token_version,
        "iat": now,
        "exp": now + timedelta(minutes=ACCESS_TOKEN_MINUTES),
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=JWT_ALGORITHM)


def hash_refresh_token(raw_token: str) -> str:
    """Hash an opaque refresh token using SHA-256 before database storage."""
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def generate_refresh_token() -> tuple[str, str]:
    """Return (raw_token, token_hash) for secure rotating refresh sessions."""
    raw = secrets.token_urlsafe(48)
    return raw, hash_refresh_token(raw)


def decode_token(token: str) -> dict:
    """Decode and validate a JWT access token. Raises jwt.PyJWTError on failure."""
    return jwt.decode(token, SECRET_KEY, algorithms=[JWT_ALGORITHM])


def password_problems(password: str) -> list[str]:
    """Return a list of validation problems for a password."""
    problems: list[str] = []
    if len(password) < 8:
        problems.append("Password must be at least 8 characters long.")
    if not any(c.isalpha() for c in password):
        problems.append("Password must contain at least one letter.")
    if not any(c.isdigit() for c in password):
        problems.append("Password must contain at least one number.")
    return problems
