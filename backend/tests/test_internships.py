"""Tests for real internship ingestion, filtering, user isolation, engagement, and caching headers."""
from __future__ import annotations

from datetime import date, timedelta

from sqlalchemy import select

from app import config
from app.database import SessionLocal
from app.models import IngestionRun, Internship, JobListing, JobSource, Skill
from app.services.internships import (
    bootstrap_internships_if_empty,
    classify_category,
    detect_work_mode,
    extract_compensation,
    extract_duration,
    extract_eligibility,
    fetch_ashby_internships,
    fetch_lever_internships,
    is_internship_posting,
    mark_expired_internships,
    refresh_all_internships,
    upsert_internship_rows,
    verify_application_urls,
)


def _register_and_login(client, email: str, password: str = "SecurePass123!") -> dict[str, str]:
    reg = client.post(
        "/api/auth/register",
        json={"name": "Test Student", "email": email, "password": password},
    )
    assert reg.status_code == 201, reg.text
    return {"Authorization": f"Bearer {reg.json()['access_token']}"}


def test_internship_classifier_filters_false_positives():
    # Reject internal / international / manager false positives
    assert is_internship_posting("Internal Auditor") is False
    assert is_internship_posting("International Communications Manager") is False
    assert is_internship_posting("AI Engineer, Internal Tools") is False
    assert is_internship_posting("Intern Program Manager (12 month contract)") is False
    assert is_internship_posting("Backend Engineer, Internationalisation") is False
    # Accept real internships across English & German public feeds
    assert is_internship_posting("Data Science Intern (2027 Start)") is True
    assert is_internship_posting("Engineering Intern – Gen AI for FP&A Platform") is True
    assert is_internship_posting("Praktikant*in Brand & Product Marketing (m/w/d)") is True
    assert is_internship_posting("Werkstudent (m/w/d) Customer Success") is True
    assert is_internship_posting("Software Engineering Co-op") is True
    assert is_internship_posting("Junior Operations Role", job_types=["Internship"]) is True


def test_metadata_extraction_is_conservative_and_honest():
    assert classify_category("PhD GenAI Research Scientist Intern") == "AI / ML"
    assert classify_category("Data Science Intern") == "Data Science"
    assert classify_category("Security Engineer Intern") == "Cybersecurity"
    assert classify_category("Product Design Intern") == "Design"
    assert classify_category("Brand Marketing Intern") == "Marketing"
    assert classify_category("Accounting Intern") == "Finance"
    assert classify_category("Product Manager Intern") == "Product"
    assert classify_category("Software Engineer Intern") == "Tech / Software"
    assert classify_category("Recruitment Support - Working Student") == "Business"

    assert detect_work_mode("Data Intern", "Remote - US", True) == "remote"
    assert detect_work_mode("Finance Intern", "Hybrid - New York, NY", None) == "hybrid"
    assert detect_work_mode("PM Intern", "In-Office", False) == "on-site"
    assert detect_work_mode("Mystery Intern", None, None) == "unknown"

    # Never invent stipend when absent
    empty_comp = extract_compensation("Work with our Python engineering team this summer.")
    assert empty_comp["is_paid"] is None
    assert empty_comp["stipend_text"] is None

    paid_comp = extract_compensation("Hourly pay: $35 - $45 / hr for undergraduate interns.")
    assert paid_comp["is_paid"] is True
    assert paid_comp["stipend_currency"] == "USD"
    assert paid_comp["stipend_min"] == 35.0
    assert paid_comp["stipend_max"] == 45.0

    unpaid_comp = extract_compensation("This is an unpaid internship for academic credit.")
    assert unpaid_comp["is_paid"] is False

    duration, start_term = extract_duration("Software Intern (Summer 2027)", "This 12 weeks paid program builds APIs.")
    assert duration == "12 weeks"
    assert start_term == "Summer 2027"
    assert extract_eligibility("PhD Data Science Intern", "Open to doctoral candidates.") == "PhD"


def test_internship_upsert_dedup_expiry_and_isolation(client):
    today = date.today()
    future_dl = today + timedelta(days=20)
    past_dl = today - timedelta(days=2)

    with SessionLocal() as db:
        src = db.scalar(select(JobSource).where(JobSource.source_name == "Test Public Intern Feed"))
        if src is None:
            src = JobSource(
                source_name="Test Public Intern Feed",
                source_type="api",
                data_kind="real",
                adapter="test_feed",
                status="ready",
                enabled=True,
            )
            db.add(src)
            db.commit()
            db.refresh(src)

        rows = [
            {
                "external_id": "test:1",
                "title": "Python Backend Intern",
                "company": "Acme Verified",
                "description": "Build REST APIs with Python, SQL, and Docker. Compensation: $30 - $40 / hr. 12 weeks.",
                "location": "Remote - Global",
                "work_mode": "remote",
                "posted_at": today,
                "deadline": future_dl,
                "application_url": "https://example.org/apply/python-intern-1",
                "industry": "Software",
            },
            {
                "external_id": "test:2",
                "title": "Marketing Intern (Expired)",
                "company": "Old Co",
                "description": "Social media marketing and content strategy internship.",
                "location": "Berlin, Germany",
                "work_mode": "on-site",
                "posted_at": today - timedelta(days=40),
                "deadline": past_dl,
                "application_url": "https://example.org/apply/marketing-expired-2",
                "industry": "Marketing",
            },
            {
                # Same content hash as test:1 with different external id -> skipped duplicate
                "external_id": "test:dup",
                "title": "Python Backend Intern",
                "company": "Acme Verified",
                "description": "Duplicate posting.",
                "location": "Remote",
                "work_mode": "remote",
                "posted_at": today,
                "deadline": future_dl,
                "application_url": "https://example.org/apply/python-intern-1",
                "industry": "Software",
            },
        ]
        summary = upsert_internship_rows(db, src, rows)
        db.commit()
        assert summary["imported"] == 2
        assert summary["skipped_duplicates"] == 1

        # Re-running updates existing records without multiplying rows
        summary2 = upsert_internship_rows(db, src, rows[:1])
        db.commit()
        assert summary2["imported"] == 0
        assert summary2["updated"] == 1

        expired_count = mark_expired_internships(db)
        assert expired_count == 0  # already marked expired on insert
        active_intern = db.scalar(select(Internship).where(Internship.external_id == "test:1"))
        expired_intern = db.scalar(select(Internship).where(Internship.external_id == "test:2"))
        assert active_intern is not None and active_intern.is_sample is False and active_intern.status == "active"
        assert expired_intern is not None and expired_intern.status == "expired"
        intern_id = active_intern.id
        expired_id = expired_intern.id
        sample_job_id = db.scalar(select(JobListing.id).limit(1))
        assert sample_job_id is not None

    # Public stats reports no-store cache header and accurate active_internships count
    pub = client.get("/api/public/stats")
    assert pub.status_code == 200
    assert "no-store" in pub.headers.get("cache-control", "")
    assert pub.json()["summary"]["active_internships"] >= 1

    # Active filter excludes expired internship
    resp = client.get("/api/internships", params={"work_mode": "remote", "paid": "true", "skill": "Python"})
    assert resp.status_code == 200, resp.text
    ids = [i["id"] for i in resp.json()["items"]]
    assert intern_id in ids
    assert expired_id not in ids

    # User data isolation: Student A saves & tracks internship and job; Student B cannot access or mutate them
    user_a = _register_and_login(client, "intern_user_a@example.com")
    user_b = _register_and_login(client, "intern_user_b@example.com")

    save_a = client.post(
        f"/api/internships/{intern_id}/save",
        json={"status": "applied", "notes": "Referred by alumni"},
        headers=user_a,
    )
    assert save_a.status_code == 201, save_a.text
    assert save_a.json()["saved_status"] == "applied"

    list_a = client.get("/api/internships/saved", headers=user_a)
    list_b = client.get("/api/internships/saved", headers=user_b)
    assert intern_id in [i["id"] for i in list_a.json()["items"]]
    assert intern_id not in [i["id"] for i in list_b.json()["items"]]

    assert client.patch(
        f"/api/internships/{intern_id}/tracking",
        json={"status": "rejected"},
        headers=user_b,
    ).status_code == 404
    assert client.delete(f"/api/internships/{intern_id}/save", headers=user_b).status_code == 404

    # Job bookmarking isolation
    assert client.post(f"/api/jobs/{sample_job_id}/save", json={"status": "saved"}, headers=user_a).status_code == 201
    assert client.get("/api/saved-jobs", headers=user_b).json()["total"] == 0
    assert client.delete(f"/api/jobs/{sample_job_id}/save", headers=user_b).status_code == 404

    # Engagement summary & weekly goal persistence
    with SessionLocal() as db:
        py_skill = db.scalar(select(Skill).where(Skill.canonical_name == "Python"))
        assert py_skill is not None
        py_id = py_skill.id
    client.post("/api/profile/skills", json={"skill_id": py_id, "proficiency": "intermediate"}, headers=user_a)
    wg = client.put(
        "/api/engagement/weekly-goal",
        json={"target_actions": 5, "focus_note": "Apply to Python internships"},
        headers=user_a,
    )
    assert wg.status_code == 200
    assert wg.json()["target_actions"] == 5

    eng = client.get("/api/engagement/summary", headers=user_a)
    assert eng.status_code == 200, eng.text
    body = eng.json()
    assert body["weekly_goal"]["target_actions"] == 5
    assert body["weekly_goal"]["completed_this_week"] >= 2
    assert body["saved_summary"]["saved_internships"] == 1
    assert body["saved_summary"]["applied_count"] == 1
    assert len(body["progress_history"]) >= 2
    assert len(body["matching_internships"]) >= 1
    assert "Matches" in body["matching_internships"][0]["match_reason"]


def test_refresh_endpoint_auth_and_error_honesty(client, monkeypatch, auth_headers):
    # Student & anonymous callers are rejected
    assert client.post("/api/internships/refresh").status_code == 403
    assert client.post("/api/internships/refresh", headers=auth_headers).status_code == 403

    # Upstream failures are honestly reported as status='error', never empty success
    def boom(*_args, **_kwargs):
        raise ConnectionError("upstream offline")

    monkeypatch.setattr("app.services.internships.fetch_arbeitnow_internships", boom)
    monkeypatch.setattr("app.services.internships.fetch_jobicy_internships", boom)
    monkeypatch.setattr("app.services.internships.fetch_greenhouse_internships", lambda **_kw: ([], ["all down"]))
    monkeypatch.setattr("app.services.internships.fetch_ashby_internships", lambda: ([], ["ashby down"]))
    monkeypatch.setattr("app.services.internships.fetch_lever_internships", lambda: ([], ["lever down"]))
    monkeypatch.setattr(config, "CRON_SECRET", "unit-test-cron-secret")

    res = client.post(
        "/api/internships/refresh",
        headers={"X-Refresh-Token": "unit-test-cron-secret"},
    )
    assert res.status_code == 200, res.text
    statuses = {s["source"]: s["status"] for s in res.json()["sources"]}
    assert statuses["Arbeitnow Internships API"] == "error"
    assert statuses["Jobicy Remote Internships API"] == "error"
    assert statuses["Greenhouse Public Career Boards"] == "partial"
    assert statuses["Ashby Public Career Boards"] == "partial"
    assert statuses["Lever Public Career Boards"] == "partial"

    with SessionLocal() as db:
        err_runs = db.scalars(select(IngestionRun).where(IngestionRun.status == "error")).all()
        assert len(err_runs) >= 2


def test_ashby_lever_parsers_and_dead_url_filter(monkeypatch):
    class _FakeResp:
        def __init__(self, payload, status_code=200):
            self._payload = payload
            self.status_code = status_code

        def raise_for_status(self):
            return None

        def json(self):
            return self._payload

        def close(self):
            return None

    def fake_get(url, **_kwargs):
        if "ashbyhq" in url:
            return _FakeResp({
                "jobs": [
                    {
                        "id": "a1",
                        "title": "Software Engineer Intern (Summer 2027)",
                        "employmentType": "Intern",
                        "isListed": True,
                        "isRemote": False,
                        "workplaceType": "Hybrid",
                        "location": "San Francisco, CA",
                        "publishedAt": "2026-12-01T10:00:00+00:00",
                        "descriptionPlain": "Build products with TypeScript and Python.",
                        "jobUrl": "https://jobs.ashbyhq.com/notion/a1",
                        "department": "Early Career",
                    },
                    {
                        "id": "a2",
                        "title": "International Sales Lead",
                        "employmentType": "FullTime",
                        "isListed": True,
                        "jobUrl": "https://jobs.ashbyhq.com/notion/a2",
                    },
                ]
            })
        if "lever.co" in url:
            return _FakeResp([
                {
                    "id": "l1",
                    "text": "AI Engineering Intern [Summer 2027]",
                    "categories": {"commitment": "Internship/Co-op", "location": "Foster City, CA", "department": "AI"},
                    "workplaceType": "on-site",
                    "createdAt": 1794011275431,
                    "descriptionPlain": "Work on ML safety systems in Python.",
                    "hostedUrl": "https://jobs.lever.co/zoox/l1",
                }
            ])
        return _FakeResp({}, status_code=404)

    monkeypatch.setattr("app.services.internships.requests.get", fake_get)
    ashby_rows, ashby_errs = fetch_ashby_internships(boards=(("notion", "Notion"),))
    assert not ashby_errs and len(ashby_rows) == 1
    assert ashby_rows[0]["company"] == "Notion"
    assert ashby_rows[0]["work_mode"] == "hybrid"

    lever_rows, lever_errs = fetch_lever_internships(boards=(("zoox", "Zoox"),))
    assert not lever_errs and len(lever_rows) == 1
    assert lever_rows[0]["company"] == "Zoox"
    assert lever_rows[0]["posted_at"] is not None

    def fake_head(url, **_kwargs):
        return _FakeResp({}, status_code=404 if "dead" in url else 200)

    monkeypatch.setattr("app.services.internships.requests.head", fake_head)
    alive, dropped = verify_application_urls([
        {"application_url": "https://example.org/alive"},
        {"application_url": "https://example.org/dead"},
    ])
    assert len(alive) == 1 and dropped == 1

    # When records already exist, bootstrap_internships_if_empty is a strict no-op.
    with SessionLocal() as db:
        assert bootstrap_internships_if_empty(db) is False


def test_all_internship_filters_and_jobs_regression(client, auth_headers):
    today = date.today()
    with SessionLocal() as db:
        src_a = db.scalar(select(JobSource).where(JobSource.source_name == "Filter Board Alpha"))
        if src_a is None:
            src_a = JobSource(
                source_name="Filter Board Alpha",
                source_type="api",
                data_kind="real",
                adapter="alpha",
                status="ready",
                enabled=True,
            )
            db.add(src_a)
            db.commit()
            db.refresh(src_a)

        src_b = db.scalar(select(JobSource).where(JobSource.source_name == "Filter Board Beta"))
        if src_b is None:
            src_b = JobSource(
                source_name="Filter Board Beta",
                source_type="api",
                data_kind="real",
                adapter="beta",
                status="ready",
                enabled=True,
            )
            db.add(src_b)
            db.commit()
            db.refresh(src_b)

        # Insert 4 distinct, unambiguous records across both sources directly so JSON skills
        # allow verifying exact token matching ("Java" vs "JavaScript", "R" vs "Marketing").
        import json as _json

        fixtures = [
            Internship(
                source_id=src_a.id,
                external_id="flt:1",
                source_name="Filter Board Alpha",
                title="JavaScript Frontend Intern",
                company="AlphaWeb",
                category="Tech / Software",
                description="Build UI with JavaScript and Marketing dashboards. 12-week program.",
                skills_json=_json.dumps(["JavaScript", "Marketing"]),
                eligibility="Undergraduate / Bachelor's",
                is_paid=True,
                stipend_text="$50/hr",
                stipend_min=50.0,
                stipend_max=50.0,
                stipend_currency="USD",
                duration="12-week",
                deadline=today + timedelta(days=10),
                posted_at=today,
                work_mode="remote",
                location="Remote - Global",
                application_url="https://example.org/flt/1",
                status="active",
                is_sample=False,
                content_hash="flt_hash_1",
            ),
            Internship(
                source_id=src_b.id,
                external_id="flt:2",
                source_name="Filter Board Beta",
                title="Core Java Backend Intern",
                company="BetaCore",
                category="Tech / Software",
                description="Backend APIs in Java and SQL. 6 months unpaid academic internship.",
                skills_json=_json.dumps(["Java", "SQL"]),
                eligibility="Master's / Graduate",
                is_paid=False,
                stipend_text="Unpaid",
                stipend_min=None,
                stipend_max=None,
                stipend_currency=None,
                duration="6 months",
                deadline=today + timedelta(days=30),
                posted_at=today - timedelta(days=1),
                work_mode="hybrid",
                location="Bengaluru, India",
                application_url="https://example.org/flt/2",
                status="active",
                is_sample=False,
                content_hash="flt_hash_2",
            ),
            Internship(
                source_id=src_a.id,
                external_id="flt:3",
                source_name="Filter Board Alpha",
                title="Statistical R Research Intern",
                company="GammaLabs",
                category="Data Science",
                description="PhD level causal inference using R.",
                skills_json=_json.dumps(["R", "Statistics"]),
                eligibility="PhD",
                is_paid=True,
                stipend_text="$5000",
                stipend_min=5000.0,
                stipend_max=5000.0,
                stipend_currency="USD",
                duration="16 weeks",
                deadline=today + timedelta(days=45),
                posted_at=today - timedelta(days=2),
                work_mode="on-site",
                location="Berlin, Germany",
                application_url="https://example.org/flt/3",
                status="active",
                is_sample=False,
                content_hash="flt_hash_3",
            ),
            Internship(
                source_id=src_b.id,
                external_id="flt:4",
                source_name="Filter Board Beta",
                title="Expired Alpha Intern",
                company="AlphaWeb",
                category="Tech / Software",
                description="Expired role.",
                skills_json=_json.dumps(["Java"]),
                eligibility="PhD",
                is_paid=True,
                stipend_min=40.0,
                stipend_max=40.0,
                duration="12 weeks",
                deadline=today - timedelta(days=3),
                posted_at=today - timedelta(days=60),
                work_mode="remote",
                location="Remote",
                application_url="https://example.org/flt/4",
                status="active",  # past deadline -> must still be excluded!
                is_sample=False,
                content_hash="flt_hash_4",
            ),
        ]
        for row in fixtures:
            if db.scalar(select(Internship).where(Internship.external_id == row.external_id)) is None:
                db.add(row)
        db.commit()

    # 1. Filters metadata includes counts and stipend bounds
    fm = client.get("/api/internships/filters").json()
    assert "Filter Board Alpha" in fm["sources"]
    assert fm["source_counts"]["Filter Board Alpha"] >= 2
    assert fm["stipend_bounds"]["max"] >= 5000.0

    # 2. Case-insensitive category & work_mode + 'onsite' alias
    cat_low = client.get("/api/internships", params={"category": "data science"}).json()
    assert any(i["title"] == "Statistical R Research Intern" for i in cat_low["items"])
    assert all(i["category"] == "Data Science" for i in cat_low["items"])

    wm_caps = client.get("/api/internships", params={"work_mode": "Remote"}).json()
    assert any(i["title"] == "JavaScript Frontend Intern" for i in wm_caps["items"])
    assert all(i["title"] != "Expired Alpha Intern" for i in wm_caps["items"])

    wm_onsite = client.get("/api/internships", params={"work_mode": "onsite"}).json()
    assert any(i["title"] == "Statistical R Research Intern" for i in wm_onsite["items"])

    # 3. Paid / Unpaid / Source filters
    unpaid = client.get("/api/internships", params={"paid": "false"}).json()
    assert [i["title"] for i in unpaid["items"]] == ["Core Java Backend Intern"]

    by_src = client.get("/api/internships", params={"source": "Filter Board Beta"}).json()
    assert [i["title"] for i in by_src["items"]] == ["Core Java Backend Intern"]

    # 4. Stipend range (excludes 5000 when max=100, and rejects min > max with 422)
    rng = client.get("/api/internships", params={"stipend_min": 20, "stipend_max": 100}).json()
    rng_titles = [i["title"] for i in rng["items"]]
    assert "JavaScript Frontend Intern" in rng_titles
    assert "Statistical R Research Intern" not in rng_titles
    assert "Core Java Backend Intern" not in rng_titles
    assert client.get("/api/internships", params={"stipend_min": 200, "stipend_max": 50}).status_code == 422

    # 5. Exact JSON skill token matching (Java != JavaScript; R != Marketing)
    java_res = client.get("/api/internships", params={"skill": "Java"}).json()
    assert [i["title"] for i in java_res["items"]] == ["Core Java Backend Intern"]

    r_res = client.get("/api/internships", params={"skill": "R"}).json()
    assert [i["title"] for i in r_res["items"]] == ["Statistical R Research Intern"]

    # 6. Duration normalization ("12 weeks" matches "12-week")
    dur = client.get("/api/internships", params={"duration": "12 weeks"}).json()
    assert "JavaScript Frontend Intern" in [i["title"] for i in dur["items"]]
    assert "Expired Alpha Intern" not in [i["title"] for i in dur["items"]]

    # 7. Title/company search + wildcard safety + location + eligibility + deadline
    comp = client.get("/api/internships", params={"search": "betaCore"}).json()
    assert [i["title"] for i in comp["items"]] == ["Core Java Backend Intern"]
    wild = client.get("/api/internships", params={"search": "%_"}).json()
    assert wild["total"] == 0

    loc = client.get("/api/internships", params={"location": "Bengaluru"}).json()
    assert [i["title"] for i in loc["items"]] == ["Core Java Backend Intern"]

    dl = client.get(
        "/api/internships",
        params={"deadline_before": (today + timedelta(days=15)).isoformat()},
    ).json()
    dl_titles = [i["title"] for i in dl["items"]]
    assert "JavaScript Frontend Intern" in dl_titles
    assert "Statistical R Research Intern" not in dl_titles
    assert client.get("/api/internships", params={"deadline_before": "not-a-date"}).status_code == 422

    # 8. Multiple filters intersection + empty match
    combo = client.get(
        "/api/internships",
        params={"category": "Tech / Software", "source": "Filter Board Alpha", "work_mode": "remote", "paid": "true"},
    ).json()
    assert [i["title"] for i in combo["items"]] == ["JavaScript Frontend Intern"]

    # 9. Pagination with active filter
    p1 = client.get("/api/internships", params={"source": "Filter Board Alpha", "page": 1, "page_size": 1}).json()
    p2 = client.get("/api/internships", params={"source": "Filter Board Alpha", "page": 2, "page_size": 1}).json()
    assert p1["total"] == 2 and p2["total"] == 2
    assert p1["items"][0]["id"] != p2["items"][0]["id"]

    # 10. Regular Jobs filter regression check
    jobs_all = client.get("/api/jobs", headers=auth_headers)
    assert jobs_all.status_code == 200 and jobs_all.json()["total"] > 0
    jobs_filtered = client.get("/api/jobs", params={"search": "Python", "page": 1, "page_size": 5}, headers=auth_headers)
    assert jobs_filtered.status_code == 200
    assert jobs_filtered.json()["total"] <= jobs_all.json()["total"]
