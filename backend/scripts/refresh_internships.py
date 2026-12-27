r"""CLI helper to refresh real internships from verified public APIs into the configured database.

Usage:
    .\.venv\Scripts\python.exe backend\scripts\refresh_internships.py
    .\.venv\Scripts\python.exe backend\scripts\refresh_internships.py --target-env TARGET_DATABASE_URL
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import build_engine_kwargs, parse_database_url
from app.main import _ensure_schema
from app.services.internships import refresh_all_internships


def main() -> int:
    parser = argparse.ArgumentParser(description="Refresh verified public internships into SkillCurrent DB.")
    parser.add_argument(
        "--target-env",
        default="DATABASE_URL",
        help="Environment variable containing the target SQLAlchemy URL (never printed).",
    )
    args = parser.parse_args()

    raw_url = os.getenv(args.target_env, "").strip()
    if not raw_url:
        from app.config import DATABASE_URL
        raw_url = DATABASE_URL

    parsed_url, meta = parse_database_url(raw_url)
    print(f"Refreshing internships into mode={meta.get('connection_mode')} host={meta.get('hostname')} db={meta.get('database')}")
    eng = create_engine(parsed_url, **build_engine_kwargs(meta))
    _ensure_schema(eng, ensure_tax=True)
    Session = sessionmaker(bind=eng, autoflush=False, autocommit=False)
    with Session() as db:
        summary = refresh_all_internships(db)
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
