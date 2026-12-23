"""Supabase GoTrue REST client for real email OTP verification."""
from __future__ import annotations

import httpx

from ..config import SUPABASE_ANON_KEY, SUPABASE_URL


class SupabaseAuthError(RuntimeError):
    """Raised when Supabase Auth rejects or fails an OTP request."""

    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


def _headers() -> dict[str, str]:
    return {
        "apikey": SUPABASE_ANON_KEY,
        "Content-Type": "application/json",
    }


def _extract_message(response: httpx.Response, fallback: str) -> str:
    try:
        data = response.json()
        if isinstance(data, dict):
            for key in ("msg", "error_description", "message", "error"):
                val = data.get(key)
                if isinstance(val, str) and val.strip():
                    return val.strip()
    except ValueError:
        pass
    return fallback


def send_email_otp(email: str, *, client: httpx.Client | None = None) -> None:
    """Send a one-time email verification code via Supabase Auth."""
    if not SUPABASE_URL or not SUPABASE_ANON_KEY:
        raise SupabaseAuthError(503, "Supabase OTP is not configured on this server.")
    url = f"{SUPABASE_URL}/auth/v1/otp"
    payload = {"email": email, "create_user": True}
    try:
        if client is not None:
            response = client.post(url, headers=_headers(), json=payload, timeout=10.0)
        else:
            with httpx.Client() as http:
                response = http.post(url, headers=_headers(), json=payload, timeout=10.0)
    except httpx.RequestError as exc:
        raise SupabaseAuthError(502, "Unable to reach Supabase email verification service.") from exc

    if response.status_code >= 400:
        status_code = 429 if response.status_code == 429 else 400 if response.status_code < 500 else 502
        raise SupabaseAuthError(
            status_code,
            _extract_message(response, "Could not send verification code. Please try again."),
        )


def verify_email_otp(email: str, token: str, *, client: httpx.Client | None = None) -> dict:
    """Verify a one-time email OTP code with Supabase Auth."""
    if not SUPABASE_URL or not SUPABASE_ANON_KEY:
        raise SupabaseAuthError(503, "Supabase OTP is not configured on this server.")
    url = f"{SUPABASE_URL}/auth/v1/verify"
    payload = {"type": "email", "email": email, "token": token.strip()}
    try:
        if client is not None:
            response = client.post(url, headers=_headers(), json=payload, timeout=10.0)
        else:
            with httpx.Client() as http:
                response = http.post(url, headers=_headers(), json=payload, timeout=10.0)
    except httpx.RequestError as exc:
        raise SupabaseAuthError(502, "Unable to reach Supabase email verification service.") from exc

    if response.status_code >= 400:
        status_code = 429 if response.status_code == 429 else 401
        raise SupabaseAuthError(
            status_code,
            _extract_message(response, "Invalid or expired verification code."),
        )
    try:
        data = response.json()
        return data if isinstance(data, dict) else {}
    except ValueError:
        return {}
