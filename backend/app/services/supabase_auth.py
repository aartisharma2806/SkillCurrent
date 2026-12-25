"""Supabase GoTrue REST client for real email OTP verification and session validation."""
from __future__ import annotations

import httpx

from .. import config

SUPABASE_URL = config.SUPABASE_URL
SUPABASE_ANON_KEY = config.SUPABASE_PUBLISHABLE_KEY


class SupabaseAuthError(RuntimeError):
    """Raised when Supabase Auth rejects or fails a request."""

    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code
        self.message = message


def _active_credentials() -> tuple[str, str]:
    url = (SUPABASE_URL or config.SUPABASE_URL).rstrip("/")
    key = SUPABASE_ANON_KEY or config.SUPABASE_PUBLISHABLE_KEY
    if not url or not key:
        raise SupabaseAuthError(503, "Supabase Auth is not configured on this server.")
    if key.startswith("sb_secret_"):
        raise SupabaseAuthError(500, "Refusing to use a secret key for public Auth requests.")
    return url, key


def _headers(api_key: str, bearer_token: str | None = None) -> dict[str, str]:
    headers = {
        "apikey": api_key,
        "Content-Type": "application/json",
    }
    if bearer_token:
        headers["Authorization"] = f"Bearer {bearer_token}"
    return headers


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
    url, key = _active_credentials()
    endpoint = f"{url}/auth/v1/otp"
    payload = {"email": email, "create_user": True}
    try:
        if client is not None:
            response = client.post(endpoint, headers=_headers(key), json=payload, timeout=10.0)
        else:
            with httpx.Client() as http:
                response = http.post(endpoint, headers=_headers(key), json=payload, timeout=10.0)
    except httpx.RequestError as exc:
        raise SupabaseAuthError(502, "Unable to reach Supabase email verification service.") from exc

    if response.status_code >= 400:
        status_code = 429 if response.status_code == 429 else 400 if response.status_code < 500 else 502
        raise SupabaseAuthError(
            status_code,
            _extract_message(response, "Could not send verification code. Please try again."),
        )


def verify_email_otp(
    email: str,
    token: str,
    *,
    otp_type: str = "email",
    client: httpx.Client | None = None,
) -> dict:
    """Verify a one-time email OTP code with Supabase Auth."""
    url, key = _active_credentials()
    endpoint = f"{url}/auth/v1/verify"
    cleaned = token.strip()

    def _call(vtype: str) -> httpx.Response:
        payload = {"type": vtype, "email": email, "token": cleaned}
        if client is not None:
            return client.post(endpoint, headers=_headers(key), json=payload, timeout=10.0)
        with httpx.Client() as http:
            return http.post(endpoint, headers=_headers(key), json=payload, timeout=10.0)

    try:
        response = _call(otp_type)
        # Supabase signup confirmations use type="signup", while signInWithOtp uses type="email".
        if response.status_code in {400, 401, 403} and otp_type == "email":
            fallback = _call("signup")
            if fallback.status_code < 400:
                response = fallback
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


def get_supabase_user(access_token: str, *, client: httpx.Client | None = None) -> dict:
    """Validate a Supabase user access token directly with GoTrue /auth/v1/user."""
    url, key = _active_credentials()
    endpoint = f"{url}/auth/v1/user"
    try:
        if client is not None:
            response = client.get(endpoint, headers=_headers(key, bearer_token=access_token), timeout=10.0)
        else:
            with httpx.Client() as http:
                response = http.get(endpoint, headers=_headers(key, bearer_token=access_token), timeout=10.0)
    except httpx.RequestError as exc:
        raise SupabaseAuthError(502, "Unable to reach Supabase Auth to verify session.") from exc

    if response.status_code >= 400:
        status_code = 429 if response.status_code == 429 else 401
        raise SupabaseAuthError(
            status_code,
            _extract_message(response, "Invalid or expired Supabase session."),
        )
    try:
        data = response.json()
    except ValueError as exc:
        raise SupabaseAuthError(502, "Unexpected response from Supabase Auth.") from exc
    if not isinstance(data, dict) or not data.get("email"):
        raise SupabaseAuthError(401, "Supabase session does not contain a verified email.")
    return data
