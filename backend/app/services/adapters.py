"""Adapters for legitimate, publicly available job data sources.

Each adapter returns a list of rows in the common ingestion schema:
title, company, location, description, posted_at, experience_level,
employment_type, source_url, external_id, metadata.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import Any

import requests

USER_AGENT = "SkillCurrent/1.0 (+https://github.com/skillcurrent)"


def fetch_remotive(config: dict[str, Any] | None = None) -> list[dict]:
    config = config or {}
    params = {}
    if config.get("search"):
        params["search"] = config["search"]
    if config.get("category"):
        params["category"] = config["category"]
    response = requests.get(
        "https://remotive.com/api/remote-jobs",
        params=params,
        headers={"User-Agent": USER_AGENT},
        timeout=30,
    )
    response.raise_for_status()
    data = response.json()
    rows = []
    for job in data.get("jobs", []):
        rows.append(
            {
                "external_id": str(job.get("id")),
                "title": job.get("title"),
                "company": job.get("company_name"),
                "location": job.get("candidate_required_location"),
                "description": job.get("description"),
                "posted_at": job.get("publication_date"),
                "experience_level": None,
                "employment_type": job.get("job_type"),
                "source_url": job.get("url"),
                "metadata": {
                    "category": job.get("category"),
                    "tags": job.get("tags"),
                    "salary": job.get("salary"),
                    "company_logo": job.get("company_logo"),
                },
            }
        )
    return rows


def fetch_arbeitnow(config: dict[str, Any] | None = None) -> list[dict]:
    config = config or {}
    response = requests.get(
        "https://www.arbeitnow.com/api/job-board-api",
        headers={"User-Agent": USER_AGENT},
        timeout=30,
    )
    response.raise_for_status()
    data = response.json()
    rows = []
    for job in data.get("data", []):
        created = job.get("created_at")
        posted_at = None
        if isinstance(created, (int, float)):
            posted_at = datetime.fromtimestamp(created, tz=timezone.utc).date().isoformat()
        elif isinstance(created, str):
            posted_at = created
        rows.append(
            {
                "external_id": job.get("slug"),
                "title": job.get("title"),
                "company": job.get("company_name"),
                "location": job.get("location"),
                "description": job.get("description"),
                "posted_at": posted_at,
                "experience_level": None,
                "employment_type": ", ".join(job.get("job_types") or []),
                "source_url": job.get("url"),
                "metadata": {
                    "remote": job.get("remote"),
                    "tags": job.get("tags"),
                },
            }
        )
    return rows


ADAPTERS = {
    "remotive": fetch_remotive,
    "arbeitnow": fetch_arbeitnow,
}


def available_adapters() -> list[str]:
    return sorted(ADAPTERS.keys())


def fetch(adapter: str, config: dict[str, Any] | None = None) -> list[dict]:
    if adapter not in ADAPTERS:
        raise ValueError(f"Unknown adapter: {adapter}")
    return ADAPTERS[adapter](config or {})
