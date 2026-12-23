"""Simple in-memory rate limiting for sensitive endpoints.

This limiter keeps counters in process memory. It protects against brute force
on a single instance. For multi-instance deployments, replace it with a shared
store such as Redis.
"""
from __future__ import annotations

import time
from collections import defaultdict, deque
from threading import Lock

from fastapi import HTTPException, Request, status

from .config import (
    RATE_LIMIT_LOGIN_ATTEMPTS,
    RATE_LIMIT_LOGIN_WINDOW_SECONDS,
    RATE_LIMIT_OTP_ATTEMPTS,
    RATE_LIMIT_OTP_WINDOW_SECONDS,
    TRUST_PROXY,
)


class RateLimiter:
    def __init__(self, max_attempts: int, window_seconds: int):
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self._events: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def _client_ip(self, request: Request) -> str:
        if TRUST_PROXY:
            forwarded = request.headers.get("x-forwarded-for")
            if forwarded:
                return forwarded.split(",")[0].strip()
        if request.client:
            return request.client.host
        return "unknown"

    def _prune(self, key: str, now: float) -> deque[float]:
        events = self._events[key]
        while events and now - events[0] > self.window_seconds:
            events.popleft()
        return events

    def check_limit(self, request: Request) -> None:
        key = self._client_ip(request)
        now = time.monotonic()
        with self._lock:
            events = self._prune(key, now)
            if len(events) >= self.max_attempts:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many attempts. Please try again later.",
                )

    def record(self, request: Request) -> None:
        key = self._client_ip(request)
        now = time.monotonic()
        with self._lock:
            events = self._prune(key, now)
            events.append(now)

    def reset(self, request: Request) -> None:
        key = self._client_ip(request)
        with self._lock:
            self._events.pop(key, None)

    def check(self, request: Request) -> None:
        key = self._client_ip(request)
        now = time.monotonic()
        with self._lock:
            events = self._prune(key, now)
            if len(events) >= self.max_attempts:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many attempts. Please try again later.",
                )
            events.append(now)


login_limiter = RateLimiter(RATE_LIMIT_LOGIN_ATTEMPTS, RATE_LIMIT_LOGIN_WINDOW_SECONDS)
register_limiter = RateLimiter(RATE_LIMIT_LOGIN_ATTEMPTS * 2, RATE_LIMIT_LOGIN_WINDOW_SECONDS)
otp_limiter = RateLimiter(RATE_LIMIT_OTP_ATTEMPTS, RATE_LIMIT_OTP_WINDOW_SECONDS)