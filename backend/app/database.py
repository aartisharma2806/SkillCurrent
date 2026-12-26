"""Database engine and session management."""
from __future__ import annotations

import re
from collections.abc import Iterator
from urllib.parse import parse_qs, quote, unquote

from sqlalchemy import create_engine, event
from sqlalchemy.engine import URL
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import DATABASE_URL, IS_VERCEL

_PLACEHOLDER_MARKERS = ("[your-password]", "[your_password]", "<password>", "<your-password>")


def _normalize_database_url(url: str) -> str:
    """Use psycopg v3 driver when given a bare postgres:// or postgresql:// URI."""
    cleaned = url.strip()
    if cleaned.startswith("postgres://"):
        return "postgresql+psycopg://" + cleaned[len("postgres://"):]
    if cleaned.startswith("postgresql://"):
        return "postgresql+psycopg://" + cleaned[len("postgresql://"):]
    return cleaned


def _classify_host_mode(host: str, port: int | None) -> str:
    lower = host.lower()
    if "pooler.supabase.com" in lower:
        if port == 5432:
            return "supabase-session-pooler"
        if port == 6543:
            return "supabase-transaction-pooler"
        return "supabase-pooler"
    if lower.endswith(".supabase.co"):
        return "supabase-direct"
    if lower in {"127.0.0.1", "localhost", "::1"}:
        return "local-loopback"
    return "other"


def parse_database_url(raw_url: str) -> tuple[str | URL, dict]:
    """Parse a database URL safely without urllib/IPv6 bracket errors on passwords.

    Returns (sqlalchemy_target, metadata). Passwords containing unencoded special
    characters ('[', ']', '@', ':', '#', '?', '/', '%') are passed straight into
    SQLAlchemy's URL.create(...) so psycopg receives the exact password without
    corrupting host/port parsing. Never logs or exposes credentials.
    """
    cleaned = raw_url.strip()
    if len(cleaned) >= 2 and cleaned[0] == cleaned[-1] and cleaned[0] in {"'", '"'}:
        cleaned = cleaned[1:-1].strip()

    if cleaned.startswith("sqlite"):
        return cleaned, {"connection_mode": "sqlite", "scheme": "sqlite"}

    if "://" not in cleaned:
        return _normalize_database_url(cleaned), {"connection_mode": "other", "scheme": "unknown"}

    raw_scheme, rest = cleaned.split("://", 1)
    raw_scheme = raw_scheme.strip().lower()
    if raw_scheme not in {"postgres", "postgresql", "postgresql+psycopg"}:
        return cleaned, {"connection_mode": "other", "scheme": raw_scheme}

    if "@" in rest:
        userinfo, host_and_rest = rest.rsplit("@", 1)
        if ":" in userinfo:
            raw_user, raw_pass = userinfo.split(":", 1)
        else:
            raw_user, raw_pass = userinfo, None
    else:
        raw_user, raw_pass = None, None
        host_and_rest = rest

    if "#" in host_and_rest:
        host_and_rest = host_and_rest.split("#", 1)[0]
    if "?" in host_and_rest:
        host_path, raw_query = host_and_rest.split("?", 1)
    else:
        host_path, raw_query = host_and_rest, ""

    if "/" in host_path:
        host_port, db_name = host_path.split("/", 1)
    else:
        host_port, db_name = host_path, ""
    db_name = unquote(db_name)

    host_port = host_port.strip()
    if host_port.startswith("["):
        end_bracket = host_port.find("]")
        if end_bracket == -1:
            raise ValueError("Malformed IPv6 host literal in DATABASE_URL.")
        host = host_port[1:end_bracket]
        remainder = host_port[end_bracket + 1:]
        if remainder.startswith(":"):
            port_str = remainder[1:]
            if not port_str.isdigit():
                raise ValueError("Invalid port in DATABASE_URL.")
            port = int(port_str)
        elif remainder == "":
            port = None
        else:
            raise ValueError("Malformed IPv6 host/port in DATABASE_URL.")
    elif ":" in host_port:
        host, port_str = host_port.rsplit(":", 1)
        if not port_str.isdigit():
            raise ValueError("Invalid port in DATABASE_URL.")
        port = int(port_str)
    else:
        host = host_port
        port = None

    host = host.strip()
    if not host:
        raise ValueError("Missing hostname in DATABASE_URL.")

    username = unquote(raw_user) if raw_user is not None else None
    password = unquote(raw_pass) if raw_pass is not None else None
    if password and any(marker in password.lower() for marker in _PLACEHOLDER_MARKERS):
        raise RuntimeError(
            "DATABASE_URL contains a placeholder password (e.g. [YOUR-PASSWORD]). "
            "Set the real database password."
        )

    qs = parse_qs(raw_query, keep_blank_values=False)
    flat_query = {k: v[0] if len(v) == 1 else v for k, v in qs.items()}
    connection_mode = _classify_host_mode(host, port)

    sa_url = URL.create(
        drivername="postgresql+psycopg",
        username=username or None,
        password=password if password is not None else None,
        host=host,
        port=port,
        database=db_name or None,
        query=flat_query,
    )
    meta = {
        "scheme": raw_scheme,
        "normalized_scheme": "postgresql+psycopg",
        "hostname": host,
        "port": port,
        "database": db_name or "(empty)",
        "connection_mode": connection_mode,
        "sslmode": qs.get("sslmode", ["(not set)"])[0],
        "has_username": bool(username),
        "username_has_project_ref_suffix": bool(username and "." in username),
        "has_password": bool(password),
        "query_param_keys": sorted(qs.keys()),
    }
    return sa_url, meta


def build_engine_kwargs(meta: dict, *, serverless: bool = False) -> dict:
    """Build SQLAlchemy create_engine kwargs tuned for SQLite or managed Postgres poolers."""
    kwargs: dict = {"pool_pre_ping": True, "future": True}
    mode = meta.get("connection_mode", "other")
    if mode == "sqlite":
        kwargs["connect_args"] = {"check_same_thread": False}
        return kwargs

    connect_args: dict = {"connect_timeout": 15}
    # Preserve any explicit sslmode/sslrootcert; default to sslmode=require on Supabase only when unset.
    if mode.startswith("supabase-") and meta.get("sslmode") == "(not set)":
        connect_args["sslmode"] = "require"
    if mode == "supabase-transaction-pooler":
        connect_args["prepare_threshold"] = None

    kwargs["connect_args"] = connect_args
    if serverless:
        kwargs.update({"pool_size": 2, "max_overflow": 3, "pool_recycle": 300})
    else:
        kwargs.update({"pool_size": 5, "max_overflow": 10, "pool_recycle": 300})
    return kwargs


def safe_db_error_summary(exc: Exception, raw_url: str | None = None) -> dict:
    """Return a secret-free diagnostic dict for database connection failures."""
    orig = getattr(exc, "orig", None)
    sqlstate = getattr(orig, "sqlstate", None) or getattr(orig, "pgcode", None)
    diag = getattr(orig, "diag", None)
    primary = getattr(diag, "message_primary", None) if diag is not None else None
    msg = " ".join((primary or str(orig if orig is not None else exc)).splitlines()).strip()
    msg = re.sub(r"postgres(?:ql)?(?:\+[a-z0-9]+)?://\S+", "[REDACTED_URL]", msg, flags=re.IGNORECASE)
    msg = re.sub(r'(for user\s+)"[^"]+"', r'\1"[REDACTED_USER]"', msg, flags=re.IGNORECASE)
    msg = re.sub(r'(user\s+)"[^"]+"', r'\1"[REDACTED_USER]"', msg, flags=re.IGNORECASE)
    msg = re.sub(r'(role\s+)"[^"]+"', r'\1"[REDACTED_USER]"', msg, flags=re.IGNORECASE)
    msg = re.sub(r"(password=)\S+", r"\1[REDACTED]", msg, flags=re.IGNORECASE)
    msg = re.sub(r"(user=)\S+", r"\1[REDACTED_USER]", msg, flags=re.IGNORECASE)
    msg = re.sub(r"\bpostgres\.[a-z0-9]{6,}\b", "postgres.[REDACTED_REF]", msg, flags=re.IGNORECASE)
    if raw_url:
        msg = msg.replace(raw_url, "[REDACTED_URL]")
        try:
            parsed, _ = parse_database_url(raw_url)
            if isinstance(parsed, URL):
                for secret in (parsed.username, parsed.password):
                    if secret and len(secret) >= 3:
                        msg = msg.replace(secret, "[REDACTED]")
                        enc = quote(secret, safe="")
                        if enc != secret:
                            msg = msg.replace(enc, "[REDACTED]")
        except Exception:
            pass
    lower = msg.lower()
    if "tenant or user not found" in lower:
        category = "tenant_or_user_not_found"
    elif sqlstate == "28P01" or "password authentication failed" in lower:
        category = "authentication"
    elif "ssl" in lower or "tls" in lower or "certificate" in lower:
        category = "ssl_tls"
    elif "could not translate host name" in lower or "getaddrinfo" in lower:
        category = "dns"
    elif "timeout" in lower or "connection refused" in lower or "network is unreachable" in lower:
        category = "network_timeout"
    elif sqlstate == "3D000":
        category = "database_not_found"
    else:
        category = "other"
    return {
        "outer_exception": type(exc).__name__,
        "inner_exception": type(orig).__name__ if orig is not None else None,
        "sqlstate": sqlstate,
        "category": category,
        "message": msg[:320],
    }


NORMALIZED_DATABASE_URL = _normalize_database_url(DATABASE_URL)
DATABASE_TARGET, DATABASE_META = parse_database_url(DATABASE_URL)
engine_kwargs = build_engine_kwargs(DATABASE_META, serverless=IS_VERCEL)

engine = create_engine(DATABASE_TARGET, **engine_kwargs)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)

if DATABASE_META.get("connection_mode") != "sqlite":
    @event.listens_for(engine, "connect")
    def _set_search_path(dbapi_connection, _connection_record) -> None:
        """Some managed Postgres poolers open a session with an empty search_path."""
        with dbapi_connection.cursor() as cursor:
            cursor.execute("SET search_path TO public")
        dbapi_connection.commit()


class Base(DeclarativeBase):
    """Declarative base for all ORM models."""


def get_db() -> Iterator[Session]:
    """FastAPI dependency that yields a database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
