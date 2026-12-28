"""End-to-end API tests for the acceptance workflow."""
from __future__ import annotations

import io
import uuid


def test_health(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_protected_route_requires_token(client):
    assert client.get("/api/jobs").status_code == 401
    assert client.get("/api/overview").status_code == 401


def test_register_validation_and_login(client):
    email = f"user_{uuid.uuid4().hex[:8]}@skillcurrent.dev"
    weak = client.post("/api/auth/register", json={"name": "Test User", "email": email, "password": "short"})
    assert weak.status_code == 422

    created = client.post("/api/auth/register",
                          json={"name": "Test User", "email": email, "password": "Strong12345"})
    assert created.status_code == 201, created.text
    token = created.json()["access_token"]

    duplicate = client.post("/api/auth/register",
                            json={"name": "Test User", "email": email, "password": "Strong12345"})
    assert duplicate.status_code == 409

    bad_login = client.post("/api/auth/login", json={"email": email, "password": "wrong-pass1"})
    assert bad_login.status_code == 401

    good_login = client.post("/api/auth/login", json={"email": email, "password": "Strong12345"})
    assert good_login.status_code == 200
    assert good_login.json()["user"]["email"] == email

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["role"] == "student"


def test_jobs_explorer(client, auth_headers):
    listing = client.get("/api/jobs", params={"page_size": 5}, headers=auth_headers)
    assert listing.status_code == 200
    body = listing.json()
    assert body["total"] > 0
    assert len(body["items"]) <= 5
    job = body["items"][0]
    assert job["skills"]

    detail = client.get(f"/api/jobs/{job['id']}", headers=auth_headers)
    assert detail.status_code == 200
    payload = detail.json()
    assert payload["description"]
    assert payload["extracted"]
    assert all(0 < item["confidence"] <= 1 for item in payload["extracted"])

    filtered = client.get("/api/jobs", params={"role": job["role"], "page_size": 100}, headers=auth_headers)
    assert filtered.status_code == 200
    assert all(item["role"] == job["role"] for item in filtered.json()["items"])

    missing = client.get("/api/jobs/999999", headers=auth_headers)
    assert missing.status_code == 404


def test_skill_catalogue_and_text_extraction(client, auth_headers):
    skills = client.get("/api/skills", headers=auth_headers)
    assert skills.status_code == 200
    assert skills.json()["total"] > 100

    normalised = client.post("/api/skills/normalize", json={"phrase": "ReactJS"}, headers=auth_headers)
    assert normalised.json()["canonical_name"] == "React"

    extracted = client.post("/api/skills/extract",
                            json={"text": "We need Python, Docker and Kubernetes skills."},
                            headers=auth_headers)
    assert extracted.status_code == 200
    names = {item["skill_name"] for item in extracted.json()["skills"]}
    assert {"Python", "Docker", "Kubernetes"} <= names


def test_analytics_endpoints(client, auth_headers):
    overview = client.get("/api/overview", headers=auth_headers)
    assert overview.status_code == 200
    body = overview.json()
    assert body["summary"]["total_listings"] > 0
    assert body["sample_size"] > 0
    assert body["top_skills"]

    demand = client.get("/api/skills/demand", headers=auth_headers)
    assert demand.status_code == 200
    demand_body = demand.json()
    for item in demand_body["items"]:
        expected = round(item["count"] / demand_body["sample_size"] * 100, 2)
        assert abs(item["demand_percentage"] - expected) < 0.05

    trends = client.get("/api/skills/trends", headers=auth_headers)
    assert trends.status_code == 200
    assert trends.json()["series"]

    emerging = client.get("/api/skills/emerging", headers=auth_headers)
    assert emerging.status_code == 200
    assert emerging.json()["min_sample_threshold"] == 10

    graph = client.get("/api/skills/graph", headers=auth_headers)
    assert graph.status_code == 200
    assert graph.json()["nodes"] and graph.json()["edges"]

    roles = client.get("/api/roles", headers=auth_headers)
    assert roles.status_code == 200
    assert len(roles.json()["roles"]) >= 5


def test_role_comparison(client, auth_headers):
    roles = [r["role_name"] for r in client.get("/api/roles", headers=auth_headers).json()["roles"]]
    comparison = client.get("/api/roles/compare", params={"roles": f"{roles[0]},{roles[1]}"},
                            headers=auth_headers)
    assert comparison.status_code == 200
    assert len(comparison.json()["roles"]) == 2
    assert comparison.json()["shared_skills"] is not None


def test_career_gap_and_learning_plan_flow(client, auth_headers):
    roles = client.get("/api/roles", headers=auth_headers).json()["roles"]
    role_name = roles[0]["role_name"]

    target = client.post("/api/career-targets", json={"role_name": role_name}, headers=auth_headers)
    assert target.status_code == 201, target.text
    target_id = target.json()["id"]

    analysis = client.post(f"/api/career-targets/{target_id}/analyze", headers=auth_headers)
    assert analysis.status_code == 200, analysis.text
    result = analysis.json()
    assert 0 <= result["coverage_score"] <= 100
    assert result["role_sample_size"] > 0
    assert result["missing"], "a user with a few skills must have missing requirements"
    assert result["methodology"]

    owned = {item["skill_id"] for item in result["possessed"] + result["insufficient"]}
    missing = {item["skill_id"] for item in result["missing"]}
    assert owned.isdisjoint(missing)

    priorities = client.get(f"/api/career-targets/{target_id}/priorities", headers=auth_headers).json()
    all_prioritised = priorities["high"] + priorities["medium"] + priorities["low"]
    assert all_prioritised
    assert all(item["explanation"] for item in all_prioritised)

    plan = client.post("/api/learning-plans",
                       json={"title": "My plan", "target_id": target_id, "role_name": role_name},
                       headers=auth_headers)
    assert plan.status_code == 201, plan.text
    plan_id = plan.json()["id"]

    top_skill = priorities["high"][0]
    added = client.post(f"/api/learning-plans/{plan_id}/items",
                        json={"skill_id": top_skill["skill_id"], "priority": "high"},
                        headers=auth_headers)
    assert added.status_code == 201, added.text
    item_id = added.json()["items"][0]["id"]

    progress = client.patch(f"/api/learning-plans/{plan_id}/items/{item_id}",
                            json={"status": "completed"}, headers=auth_headers)
    assert progress.status_code == 200
    assert progress.json()["progress_pct"] == 100.0
    assert progress.json()["items"][0]["status"] == "completed"

    fetched = client.get(f"/api/learning-plans/{plan_id}", headers=auth_headers)
    assert fetched.json()["items"][0]["status"] == "completed"

    plans = client.get("/api/learning-plans", headers=auth_headers)
    assert any(p["id"] == plan_id for p in plans.json())

    invalid = client.patch(f"/api/learning-plans/{plan_id}/items/{item_id}",
                           json={"status": "done"}, headers=auth_headers)
    assert invalid.status_code == 422

    deleted = client.delete(f"/api/learning-plans/{plan_id}", headers=auth_headers)
    assert deleted.status_code == 204


def test_user_skill_management(client, auth_headers):
    skills = client.get("/api/skills", params={"search": "docker"}, headers=auth_headers).json()["items"]
    assert skills
    skill_id = skills[0]["id"]

    added = client.post("/api/profile/skills", json={"skill_id": skill_id, "proficiency": "beginner"},
                        headers=auth_headers)
    assert added.status_code == 201
    assert any(s["skill_id"] == skill_id for s in added.json())

    updated = client.patch(f"/api/profile/skills/{skill_id}", json={"skill_id": skill_id,
                          "proficiency": "advanced"}, headers=auth_headers)
    assert updated.status_code == 200
    assert next(s for s in updated.json() if s["skill_id"] == skill_id)["proficiency"] == "advanced"

    bad = client.patch(f"/api/profile/skills/{skill_id}", json={"skill_id": skill_id,
                        "proficiency": "wizard"}, headers=auth_headers)
    assert bad.status_code == 422

    removed = client.delete(f"/api/profile/skills/{skill_id}", headers=auth_headers)
    assert removed.status_code == 200
    assert not any(s["skill_id"] == skill_id for s in removed.json())


def test_csv_import_requires_role_and_validates(client, auth_headers, admin_headers):
    csv_body = (
        "title,company,location,description,posted_at,experience_level\n"
        "Python Developer,Acme,Bengaluru,\"We need Python, FastAPI and PostgreSQL experience. "
        "You will build APIs and work with SQL daily.\",2026-11-01,mid\n"
    )
    files = {"file": ("jobs.csv", io.BytesIO(csv_body.encode()), "text/csv")}

    forbidden = client.post("/api/jobs/import", files=files, data={"source_name": "CSV Test"},
                            headers=auth_headers)
    assert forbidden.status_code == 403

    files = {"file": ("jobs.csv", io.BytesIO(csv_body.encode()), "text/csv")}
    summary = client.post("/api/jobs/import", files=files, data={"source_name": "CSV Test"},
                          headers=admin_headers)
    assert summary.status_code == 200, summary.text
    assert summary.json()["imported"] == 1
    assert summary.json()["skills_extracted"] >= 3

    # importing the same file again must not create duplicates
    files = {"file": ("jobs.csv", io.BytesIO(csv_body.encode()), "text/csv")}
    again = client.post("/api/jobs/import", files=files, data={"source_name": "CSV Test"},
                        headers=admin_headers)
    assert again.json()["imported"] == 0
    assert again.json()["skipped_duplicates"] == 1

    bad_csv = {"file": ("bad.csv", io.BytesIO(b"foo,bar\n1,2\n"), "text/csv")}
    rejected = client.post("/api/jobs/import", files=bad_csv, headers=admin_headers)
    assert rejected.status_code == 422


def test_sources_and_quality(client, auth_headers):
    response = client.get("/api/sources", headers=auth_headers)
    assert response.status_code == 200
    body = response.json()
    assert body["sources"]
    assert body["quality"]["total_listings"] > 0
    assert body["quality"]["source_distribution"]
    assert "average_confidence" in body["quality"]


def test_roadmap_role_selection_for_new_student_without_targets(client):
    reg = client.post(
        "/api/auth/register",
        json={"name": "Fresh Roadmap Student", "email": "roadmap_fresh@example.com", "password": "SecurePass123!"},
    )
    assert reg.status_code == 201, reg.text
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    # New student starts with 0 career targets, yet GET /api/roles must return available roles.
    assert client.get("/api/career-targets", headers=headers).json() == []
    roles_resp = client.get("/api/roles", headers=headers)
    assert roles_resp.status_code == 200, roles_resp.text
    roles = roles_resp.json()["roles"]
    assert len(roles) >= 5
    chosen_role = roles[0]["role_name"]

    # Selecting a role creates the career target idempotently.
    t1 = client.post("/api/career-targets", json={"role_name": chosen_role}, headers=headers)
    assert t1.status_code == 201, t1.text
    t2 = client.post("/api/career-targets", json={"role_name": chosen_role}, headers=headers)
    assert t2.status_code == 201 and t2.json()["id"] == t1.json()["id"]
    target_id = t1.json()["id"]

    # Both Build Roadmap from Gaps and Create Empty Plan succeed.
    gen = client.post(
        "/api/learning-plans/generate-roadmap",
        json={"target_id": target_id, "title": f"{chosen_role} Auto Roadmap"},
        headers=headers,
    )
    assert gen.status_code == 201, gen.text
    assert gen.json()["role_name"] == chosen_role
    assert len(gen.json()["items"]) > 0

    empty = client.post(
        "/api/learning-plans",
        json={"target_id": target_id, "role_name": chosen_role, "title": f"{chosen_role} Custom Plan"},
        headers=headers,
    )
    assert empty.status_code == 201, empty.text
    assert empty.json()["items"] == []

    # Both plans remain saved and visible.
    plans = client.get("/api/learning-plans", headers=headers).json()
    titles = {p["title"] for p in plans}
    assert f"{chosen_role} Auto Roadmap" in titles
    assert f"{chosen_role} Custom Plan" in titles
