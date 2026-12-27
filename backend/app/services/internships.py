"""Real-world internship ingestion service using verified, legitimate public JSON APIs.

Sources (all live-verified HTTP 200 public endpoints, no scraping or ToS bypass):
1. Arbeitnow Public Job Board API (https://www.arbeitnow.com/api/job-board-api)
2. Jobicy Public Remote Jobs API (https://jobicy.com/api/v2/remote-jobs)
3. Greenhouse Official Public Job Board API (https://boards-api.greenhouse.io/v1/boards/<board>/jobs)

Strict honesty guarantees:
- Never invents companies, stipends, deadlines, eligibility, or application URLs.
- Fields absent in the source posting remain None / "unknown".
- Every record keeps is_sample=False and links to its real source application URL.
- Failed upstream fetches are recorded as IngestionRun errors and never disguised as empty success.
"""
from __future__ import annotations

import hashlib
import html
import json
import logging
import re
from datetime import date, datetime, timezone
from typing import Any

import requests
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import IngestionRun, Internship, JobSource
from ..nlp.extractor import clean_text, extract_skills

logger = logging.getLogger("skillcurrent.internships")

USER_AGENT = "SkillCurrent/1.0 (+https://skillcurrentt.vercel.app)"
REQUEST_TIMEOUT = 18

GREENHOUSE_BOARDS: tuple[tuple[str, str], ...] = (
    ("databricks", "Databricks"),
    ("airbnb", "Airbnb"),
    ("stripe", "Stripe"),
    ("cloudflare", "Cloudflare"),
    ("figma", "Figma"),
    ("roblox", "Roblox"),
    ("coinbase", "Coinbase"),
    ("mongodb", "MongoDB"),
)

_INTERN_TITLE_RE = re.compile(
    r"\b(intern|internship|interns|co-op|coop|apprentice|apprenticeship|werkstudent\w*|praktikant\w*|praktikum|working\s+student|trainee)\b",
    re.I,
)
_FALSE_POS_RE = re.compile(
    r"\b(intern\s+program\s+manager|internal|international|internet)\b",
    re.I,
)
_EXPLICIT_INTERN_RE = re.compile(
    r"\b(internship|co-op|coop|werkstudent\w*|praktikant\w*|praktikum|working\s+student)\b",
    re.I,
)
_TAG_RE = re.compile(r"<[^>]+>")
_SCRIPT_STYLE_RE = re.compile(r"<(script|style)[^>]*>.*?</\1>", re.I | re.S)
_WS_RE = re.compile(r"\s+")

_DURATION_RE = re.compile(
    r"\b(\d{1,2}\s*[-–to]{0,3}\s*\d{0,2}\s*(?:week|month)s?|summer\s+20\d{2}|winter\s+20\d{2}|spring\s+20\d{2}|fall\s+20\d{2})\b",
    re.I,
)
_STIPEND_RE = re.compile(
    r"([$€£₹]\s?[\d,]+(?:\.\d+)?(?:\s*[kK])?(?:\s*[-–to]+\s*[$€£₹]?\s?[\d,]+(?:\.\d+)?(?:\s*[kK])?)?\s*(?:/\s*(?:hr|hour|mo|month|wk|week|yr|year)|per\s+(?:hour|month|week|year))?)",
    re.I,
)
_UNPAID_RE = re.compile(r"\bunpaid\b|\bno\s+(?:monetary\s+)?compensation\b", re.I)
_PAID_RE = re.compile(r"\bpaid\s+internship\b|\bhourly\s+(?:rate|pay|wage)\b|\bmonthly\s+stipend\b|\bbase\s+(?:salary|pay)\b", re.I)


def strip_html(raw: str | None) -> str:
    if not raw:
        return ""
    text = _SCRIPT_STYLE_RE.sub(" ", str(raw))
    text = re.sub(r"<(?:br|/p|/div|/li|/h[1-6])[^>]*>", "\n", text, flags=re.I)
    text = _TAG_RE.sub(" ", text)
    text = html.unescape(text)
    lines = [_WS_RE.sub(" ", line).strip() for line in text.splitlines()]
    return "\n".join(line for line in lines if line)[:12000]


def is_internship_posting(title: str | None, job_types: list[str] | None = None) -> bool:
    tl = (title or "").strip()
    if not tl:
        return False
    if _FALSE_POS_RE.search(tl) and not _EXPLICIT_INTERN_RE.search(tl):
        return False
    if _INTERN_TITLE_RE.search(tl):
        return True
    if job_types:
        jt = " ".join(str(x) for x in job_types).lower()
        if any(k in jt for k in ("internship", "praktikum", "werkstudent", "working student", "apprentice")):
            return True
    return False


def classify_category(title: str, industry: str = "", description: str = "") -> str:
    hay = f"{title} {industry}".lower()
    if any(k in hay for k in ("ai ", "ai/", "gen ai", "genai", "machine learning", "ml ", "llm", "deep learning", "nlp", "applied scientist", "research scientist")):
        return "AI / ML"
    if any(k in hay for k in ("data scien", "data analy", "data engineer", "analytics", "business intelligence", "bi ")):
        return "Data Science"
    if any(k in hay for k in ("cyber", "security", "infosec", "soc ", "penetration", "appsec")):
        return "Cybersecurity"
    if any(k in hay for k in ("design", "ux", "ui/", "product design", "graphic", "brand design", "creative")):
        return "Design"
    if any(k in hay for k in ("marketing", "content", "social media", "communications", "pr ", "seo", "growth", "brand")):
        return "Marketing"
    if any(k in hay for k in ("finance", "accounting", "audit", "tax", "fp&a", "investment", "treasury", "economics")):
        return "Finance"
    if any(k in hay for k in ("product manager", "product management", "product ops", "program manager")):
        return "Product"
    if any(k in hay for k in ("software", "engineer", "developer", "backend", "frontend", "full stack", "fullstack", "devops", "cloud", "sre", "ios", "android", "qa", "test", "it ", "systems", "platform")):
        return "Tech / Software"
    if any(k in hay for k in ("business", "operations", "sales", "hr", "people", "recruit", "talent", "strategy", "consult", "legal", "customer success", "support")):
        return "Business"
    # Secondary light check against description only if title was ambiguous
    dlow = description[:600].lower()
    if any(k in dlow for k in ("software engineering", "backend", "frontend", "full-stack", "python", "typescript")):
        return "Tech / Software"
    return "Other"


def detect_work_mode(title: str, location: str | None, remote_flag: bool | None = None) -> str:
    if remote_flag is True:
        return "remote"
    hay = f"{title} {location or ''}".lower()
    if "hybrid" in hay:
        return "hybrid"
    if "remote" in hay or "home based" in hay or "anywhere" in hay or "work from home" in hay:
        return "remote"
    if "in-office" in hay or "on-site" in hay or "onsite" in hay or "office" in hay:
        return "on-site"
    if location and location.strip() and remote_flag is False:
        return "on-site"
    return "unknown"


def extract_eligibility(title: str, description: str) -> str | None:
    hay = f"{title} {description[:3000]}".lower()
    found: list[str] = []
    if re.search(r"\bhigh school\b", hay):
        found.append("High school")
    if re.search(r"\bphd\b|\bdoctoral\b", hay):
        found.append("PhD")
    if re.search(r"\bmaster'?s\b|\bm\.?s\.?\b|\bgraduate student\b", hay):
        found.append("Master's / Graduate")
    if re.search(r"\bbachelor'?s\b|\bundergraduate\b|\bb\.?s\.?\b|\bb\.?tech\b", hay):
        found.append("Undergraduate / Bachelor's")
    if not found and re.search(r"\bcurrently enrolled\b|\bstudent\b|\bwerkstudent\b|\bpraktikant\b", hay):
        found.append("Currently enrolled students")
    return ", ".join(found[:3]) if found else None


def _parse_money_token(token: str) -> float | None:
    cleaned = token.replace(",", "").strip().lower()
    mult = 1.0
    if cleaned.endswith("k"):
        mult = 1000.0
        cleaned = cleaned[:-1]
    try:
        val = float(cleaned) * mult
    except ValueError:
        return None
    if val <= 0 or val > 10_000_000:
        return None
    return val


def extract_compensation(description: str, salary_field: str | None = None) -> dict[str, Any]:
    """Extract only explicitly disclosed paid/unpaid/stipend info; otherwise return None."""
    source_text = " ".join(x for x in (salary_field or "", description[:2500]) if x)
    is_paid: bool | None = None
    stipend_text: str | None = None
    stipend_min: float | None = None
    stipend_max: float | None = None
    currency: str | None = None

    if _UNPAID_RE.search(source_text):
        is_paid = False
        stipend_text = "Unpaid (stated in listing)"
        return {
            "is_paid": is_paid,
            "stipend_text": stipend_text,
            "stipend_min": None,
            "stipend_max": None,
            "stipend_currency": None,
        }

    # Prefer explicit compensation snippets (salary field or lines mentioning pay/stipend/hour/month)
    candidates = [salary_field] if salary_field else []
    if not candidates:
        for line in description.splitlines():
            low = line.lower()
            if any(k in low for k in ("pay", "salary", "stipend", "hourly", "compensation", "wage", "remuneration")):
                candidates.append(line)
    for snippet in candidates:
        if not snippet:
            continue
        match = _STIPEND_RE.search(snippet)
        if match:
            raw = match.group(1).strip()
            curr_map = {"$": "USD", "€": "EUR", "£": "GBP", "₹": "INR"}
            currency = curr_map.get(raw[0], None)
            nums = re.findall(r"[\d,]+(?:\.\d+)?\s*[kK]?", raw)
            parsed = [v for v in (_parse_money_token(n) for n in nums[:2]) if v is not None]
            if parsed:
                stipend_min = parsed[0]
                stipend_max = parsed[1] if len(parsed) > 1 else parsed[0]
                is_paid = True
                stipend_text = raw[:160]
                break

    if is_paid is None and _PAID_RE.search(source_text):
        is_paid = True

    return {
        "is_paid": is_paid,
        "stipend_text": stipend_text,
        "stipend_min": stipend_min,
        "stipend_max": stipend_max,
        "stipend_currency": currency,
    }


def extract_duration(title: str, description: str) -> tuple[str | None, str | None]:
    """Return (duration, start_date_term) when explicitly stated in title/opening text."""
    opening = f"{title}\n{description[:1800]}"
    duration: str | None = None
    start_date: str | None = None
    for m in _DURATION_RE.finditer(opening):
        token = _WS_RE.sub(" ", m.group(1)).strip()
        if any(season in token.lower() for season in ("summer", "winter", "spring", "fall")):
            if not start_date:
                start_date = token[:80]
        else:
            if not duration:
                duration = token[:120]
        if duration and start_date:
            break
    return duration, start_date


def _parse_iso_date(raw: Any) -> date | None:
    if raw is None:
        return None
    if isinstance(raw, (int, float)):
        try:
            return datetime.fromtimestamp(raw, tz=timezone.utc).date()
        except (ValueError, OSError):
            return None
    s = str(raw).strip()
    if not s:
        return None
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00")).date()
    except ValueError:
        try:
            return date.fromisoformat(s[:10])
        except ValueError:
            return None


def content_hash_internship(title: str, company: str | None, url: str) -> str:
    raw = f"{(title or '').strip().lower()}|{(company or '').strip().lower()}|{(url or '').strip().lower()}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def extract_skill_names(text: str) -> list[str]:
    if not text or len(text) < 20:
        return []
    found = extract_skills(clean_text(text)[:8000])
    seen: set[str] = set()
    names: list[str] = []
    for item in found:
        if item.skill_name not in seen:
            seen.add(item.skill_name)
            names.append(item.skill_name)
    return names[:25]


def fetch_arbeitnow_internships(max_pages: int = 3) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    seen_slugs: set[str] = set()
    for page in range(1, max_pages + 1):
        resp = requests.get(
            "https://www.arbeitnow.com/api/job-board-api",
            params={"page": page},
            headers={"User-Agent": USER_AGENT},
            timeout=REQUEST_TIMEOUT,
        )
        resp.raise_for_status()
        items = resp.json().get("data", [])
        if not items:
            break
        for job in items:
            slug = str(job.get("slug") or "").strip()
            title = str(job.get("title") or "").strip()
            url = str(job.get("url") or "").strip()
            job_types = job.get("job_types") or []
            if not slug or not url.startswith(("http://", "https://")) or slug in seen_slugs:
                continue
            if not is_internship_posting(title, job_types):
                continue
            seen_slugs.add(slug)
            description = strip_html(job.get("description"))
            location = str(job.get("location") or "").strip() or None
            remote_flag = bool(job.get("remote")) if job.get("remote") is not None else None
            rows.append(
                {
                    "external_id": f"arbeitnow:{slug}"[:200],
                    "title": title[:240],
                    "company": (str(job.get("company_name") or "").strip()[:160] or None),
                    "company_logo": None,
                    "description": description or f"{title} at {job.get('company_name') or 'Employer'}",
                    "location": location[:200] if location else None,
                    "work_mode": detect_work_mode(title, location, remote_flag),
                    "posted_at": _parse_iso_date(job.get("created_at")),
                    "deadline": None,
                    "application_url": url[:600],
                    "industry": " ".join(str(t) for t in (job.get("tags") or [])),
                    "salary_field": None,
                }
            )
    return rows


def fetch_jobicy_internships() -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    seen_ids: set[str] = set()
    for tag in ("internship", "intern"):
        resp = requests.get(
            "https://jobicy.com/api/v2/remote-jobs",
            params={"count": 50, "tag": tag},
            headers={"User-Agent": USER_AGENT},
            timeout=REQUEST_TIMEOUT,
        )
        resp.raise_for_status()
        for job in resp.json().get("jobs", []):
            jid = str(job.get("id") or "").strip()
            title = str(job.get("jobTitle") or "").strip()
            url = str(job.get("url") or "").strip()
            job_types = job.get("jobType") or []
            if not jid or not url.startswith(("http://", "https://")) or jid in seen_ids:
                continue
            if not is_internship_posting(title, job_types):
                continue
            seen_ids.add(jid)
            description = strip_html(job.get("jobDescription") or job.get("jobExcerpt"))
            location = str(job.get("jobGeo") or "Remote").strip()
            logo = str(job.get("companyLogo") or "").strip()
            salary_text = None
            if job.get("annualSalaryMin") or job.get("annualSalaryMax"):
                curr = job.get("salaryCurrency") or ""
                salary_text = f"{curr} {job.get('annualSalaryMin') or ''}–{job.get('annualSalaryMax') or ''}/year".strip()
            rows.append(
                {
                    "external_id": f"jobicy:{jid}"[:200],
                    "title": title[:240],
                    "company": (str(job.get("companyName") or "").strip()[:160] or None),
                    "company_logo": logo[:500] if logo.startswith(("http://", "https://")) else None,
                    "description": description or f"{title} at {job.get('companyName') or 'Employer'}",
                    "location": location[:200] if location else "Remote",
                    "work_mode": detect_work_mode(title, location, remote_flag=True),
                    "posted_at": _parse_iso_date(job.get("pubDate")),
                    "deadline": _parse_iso_date(job.get("expiryDate")),
                    "application_url": url[:600],
                    "industry": " ".join(str(x) for x in (job.get("jobIndustry") or [])),
                    "salary_field": salary_text,
                }
            )
    return rows


def fetch_greenhouse_internships(boards: tuple[tuple[str, str], ...] = GREENHOUSE_BOARDS) -> tuple[list[dict[str, Any]], list[str]]:
    """Fetch verified internships from official public Greenhouse career board APIs."""
    rows: list[dict[str, Any]] = []
    errors: list[str] = []
    for token, company_label in boards:
        try:
            list_resp = requests.get(
                f"https://boards-api.greenhouse.io/v1/boards/{token}/jobs",
                params={"content": "false"},
                headers={"User-Agent": USER_AGENT},
                timeout=REQUEST_TIMEOUT,
            )
            list_resp.raise_for_status()
            jobs = list_resp.json().get("jobs", [])
            matched = [j for j in jobs if is_internship_posting(j.get("title"))]
            for j in matched[:15]:
                jid = j.get("id")
                title = str(j.get("title") or "").strip()
                url = str(j.get("absolute_url") or "").strip()
                if not jid or not url.startswith(("http://", "https://")):
                    continue
                location = str((j.get("location") or {}).get("name") or "").strip() or None
                description = ""
                industry = ""
                try:
                    detail_resp = requests.get(
                        f"https://boards-api.greenhouse.io/v1/boards/{token}/jobs/{jid}",
                        headers={"User-Agent": USER_AGENT},
                        timeout=REQUEST_TIMEOUT,
                    )
                    if detail_resp.ok:
                        detail = detail_resp.json()
                        description = strip_html(detail.get("content"))
                        depts = detail.get("departments") or []
                        industry = " ".join(str(d.get("name") or "") for d in depts)
                except Exception:
                    # Keep the real posting even if the detail fetch times out.
                    description = f"{title} at {company_label} ({location or 'location stated on application page'})."
                rows.append(
                    {
                        "external_id": f"greenhouse:{token}:{jid}"[:200],
                        "title": title[:240],
                        "company": company_label,
                        "company_logo": None,
                        "description": description or f"{title} at {company_label}.",
                        "location": location[:200] if location else None,
                        "work_mode": detect_work_mode(title, location, None),
                        "posted_at": _parse_iso_date(j.get("updated_at")),
                        "deadline": None,
                        "application_url": url[:600],
                        "industry": industry,
                        "salary_field": None,
                    }
                )
        except Exception as exc:
            msg = f"{token}: {type(exc).__name__}"
            logger.warning("greenhouse_fetch_failed %s", msg)
            errors.append(msg)
    return rows, errors


def _get_or_create_internship_source(db: Session, name: str, adapter: str, endpoint_url: str, description: str) -> JobSource:
    source = db.scalar(select(JobSource).where(JobSource.source_name == name))
    if source is None:
        source = JobSource(
            source_name=name,
            source_type="api",
            data_kind="real",
            adapter=adapter,
            endpoint_url=endpoint_url,
            description=description,
            status="ready",
            enabled=True,
        )
        db.add(source)
        db.flush()
    return source


def upsert_internship_rows(db: Session, source: JobSource, rows: list[dict[str, Any]]) -> dict[str, int]:
    now = datetime.now(timezone.utc)
    today = now.date()
    imported = updated = skipped = 0

    existing_by_ext = {
        rec.external_id: rec
        for rec in db.scalars(select(Internship).where(Internship.source_id == source.id)).all()
    }
    seen_hashes = set(db.scalars(select(Internship.content_hash)).all())

    for row in rows:
        ext_id = str(row.get("external_id") or "").strip()[:200]
        title = str(row.get("title") or "").strip()[:240]
        url = str(row.get("application_url") or "").strip()[:600]
        if not ext_id or not title or not url.startswith(("http://", "https://")):
            continue
        description = (row.get("description") or "").strip() or f"{title} at {row.get('company') or 'Employer'}."
        company = row.get("company")
        deadline = row.get("deadline")
        chash = content_hash_internship(title, company, url)

        category = classify_category(title, row.get("industry") or "", description)
        skills = extract_skill_names(f"{title}\n{description}")
        eligibility = extract_eligibility(title, description)
        comp = extract_compensation(description, row.get("salary_field"))
        duration, start_date = extract_duration(title, description)
        computed_status = "expired" if (deadline and deadline < today) else "active"

        existing = existing_by_ext.get(ext_id)
        if existing is not None:
            existing.title = title
            existing.company = company
            existing.company_logo = row.get("company_logo") or existing.company_logo
            existing.category = category
            existing.description = description
            existing.skills_json = json.dumps(skills)
            existing.eligibility = eligibility
            existing.is_paid = comp["is_paid"]
            existing.stipend_text = comp["stipend_text"]
            existing.stipend_min = comp["stipend_min"]
            existing.stipend_max = comp["stipend_max"]
            existing.stipend_currency = comp["stipend_currency"]
            existing.duration = duration
            existing.start_date = start_date
            existing.deadline = deadline
            existing.posted_at = row.get("posted_at") or existing.posted_at
            existing.work_mode = row.get("work_mode") or existing.work_mode
            existing.location = row.get("location") or existing.location
            existing.application_url = url
            existing.last_verified_at = now
            existing.status = computed_status
            existing.content_hash = chash
            updated += 1
            continue

        if chash in seen_hashes:
            skipped += 1
            continue

        seen_hashes.add(chash)
        rec = Internship(
            source_id=source.id,
            external_id=ext_id,
            source_name=source.source_name,
            title=title,
            company=company,
            company_logo=row.get("company_logo"),
            category=category,
            description=description,
            skills_json=json.dumps(skills),
            eligibility=eligibility,
            is_paid=comp["is_paid"],
            stipend_text=comp["stipend_text"],
            stipend_min=comp["stipend_min"],
            stipend_max=comp["stipend_max"],
            stipend_currency=comp["stipend_currency"],
            duration=duration,
            start_date=start_date,
            deadline=deadline,
            posted_at=row.get("posted_at"),
            work_mode=row.get("work_mode") or "unknown",
            location=row.get("location"),
            application_url=url,
            first_discovered_at=now,
            last_verified_at=now,
            status=computed_status,
            is_sample=False,
            content_hash=chash,
        )
        db.add(rec)
        existing_by_ext[ext_id] = rec
        imported += 1

    return {"imported": imported, "updated": updated, "skipped_duplicates": skipped}


def mark_expired_internships(db: Session) -> int:
    today = date.today()
    rows = db.scalars(
        select(Internship).where(Internship.status == "active", Internship.deadline.is_not(None), Internship.deadline < today)
    ).all()
    for row in rows:
        row.status = "expired"
    return len(rows)


def refresh_all_internships(db: Session) -> dict[str, Any]:
    """Fetch and upsert real internships from all verified public API sources."""
    now = datetime.now(timezone.utc)
    sources_spec = [
        (
            "Arbeitnow Internships API",
            "arbeitnow_internships",
            "https://www.arbeitnow.com/api/job-board-api",
            "Real internships, working-student, and praktikum roles from the public Arbeitnow API.",
            lambda: (fetch_arbeitnow_internships(max_pages=3), []),
        ),
        (
            "Jobicy Remote Internships API",
            "jobicy_internships",
            "https://jobicy.com/api/v2/remote-jobs",
            "Real remote internships with expiry dates from the public Jobicy API.",
            lambda: (fetch_jobicy_internships(), []),
        ),
        (
            "Greenhouse Public Career Boards",
            "greenhouse_internships",
            "https://boards-api.greenhouse.io/v1/boards/",
            "Direct internships from public Greenhouse employer career boards (Databricks, Airbnb, Stripe, Cloudflare, Figma, Roblox, Coinbase, MongoDB).",
            fetch_greenhouse_internships,
        ),
    ]

    totals = {"imported": 0, "updated": 0, "skipped_duplicates": 0, "expired_marked": 0}
    results: list[dict[str, Any]] = []

    for name, adapter, endpoint, desc, fetcher in sources_spec:
        source = _get_or_create_internship_source(db, name, adapter, endpoint, desc)
        run = IngestionRun(
            source_id=source.id,
            adapter=adapter,
            status="running",
            started_at=datetime.now(timezone.utc),
        )
        db.add(run)
        db.commit()
        db.refresh(run)

        try:
            rows, sub_errors = fetcher()
            counts = upsert_internship_rows(db, source, rows)
            source.last_imported_at = datetime.now(timezone.utc)
            source.status = "ready" if not sub_errors else "partial"
            source.last_error = "; ".join(sub_errors) if sub_errors else None
            run.status = "success" if not sub_errors else "partial"
            run.imported = counts["imported"]
            run.skipped_duplicates = counts["skipped_duplicates"]
            run.finished_at = datetime.now(timezone.utc)
            run.error = "; ".join(sub_errors) if sub_errors else None
            run.details = json.dumps({"updated": counts["updated"], "fetched": len(rows)})
            db.commit()

            totals["imported"] += counts["imported"]
            totals["updated"] += counts["updated"]
            totals["skipped_duplicates"] += counts["skipped_duplicates"]
            results.append(
                {
                    "source": name,
                    "status": run.status,
                    "fetched": len(rows),
                    **counts,
                    "warnings": sub_errors,
                }
            )
        except Exception as exc:
            db.rollback()
            err_text = f"{type(exc).__name__}: {str(exc)[:240]}"
            logger.warning("internship_source_failed source=%s err=%s", name, err_text)
            src = db.get(JobSource, source.id)
            run_row = db.get(IngestionRun, run.id)
            if src is not None:
                src.status = "error"
                src.last_error = err_text
            if run_row is not None:
                run_row.status = "error"
                run_row.error = err_text
                run_row.finished_at = datetime.now(timezone.utc)
            db.commit()
            results.append(
                {
                    "source": name,
                    "status": "error",
                    "fetched": 0,
                    "imported": 0,
                    "updated": 0,
                    "skipped_duplicates": 0,
                    "error": err_text,
                }
            )

    expired = mark_expired_internships(db)
    db.commit()
    totals["expired_marked"] = expired

    active_count = len(db.scalars(select(Internship.id).where(Internship.status == "active")).all())
    return {
        "refreshed_at": now.isoformat(),
        "active_internships": active_count,
        **totals,
        "sources": results,
    }
