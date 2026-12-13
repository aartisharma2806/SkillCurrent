"""Learning roadmap generation.

A roadmap is a saved learning plan whose items carry a stage, prerequisites,
milestones, a practical project, estimated hours and links to legitimate
documentation. Progress is stored in the normal learning plan tables.
"""
from __future__ import annotations

import json
from typing import Any

from sqlalchemy.orm import Session

from ..analytics.career import analyse_gap
from ..models import CareerTarget, Skill, UserSkill

STAGE_BY_DIFFICULTY = {1: "beginner", 2: "intermediate", 3: "advanced"}

# Curated prerequisite links. Only skills that exist in the taxonomy are kept.
PREREQUISITES: dict[str, list[str]] = {
    "React": ["JavaScript", "HTML", "CSS"],
    "Next.js": ["React", "JavaScript", "TypeScript"],
    "Vue.js": ["JavaScript", "HTML", "CSS"],
    "Angular": ["TypeScript", "HTML", "CSS"],
    "Svelte": ["JavaScript", "HTML", "CSS"],
    "Node.js": ["JavaScript"],
    "Express.js": ["Node.js"],
    "NestJS": ["Node.js", "TypeScript"],
    "Django": ["Python"],
    "Flask": ["Python"],
    "FastAPI": ["Python"],
    "Spring Boot": ["Java"],
    "ASP.NET Core": ["C#"],
    "Ruby on Rails": ["Ruby"],
    "Laravel": ["PHP"],
    "Kubernetes": ["Docker", "Linux"],
    "Terraform": ["Cloud Computing", "Linux"],
    "Helm": ["Kubernetes"],
    "PyTorch": ["Python", "Machine Learning"],
    "TensorFlow": ["Python", "Machine Learning"],
    "Scikit-learn": ["Python", "Machine Learning"],
    "LangChain": ["Python", "Large Language Models"],
    "Retrieval Augmented Generation": ["Large Language Models", "Embeddings"],
    "dbt": ["SQL", "Data Warehousing"],
    "Apache Spark": ["Python", "SQL"],
    "Apache Airflow": ["Python", "SQL"],
    "PostgreSQL": ["SQL"],
    "MongoDB": ["NoSQL"],
    "Redis": ["Databases"],
    "GraphQL": ["REST API"],
    "Microservices": ["REST API", "Docker"],
    "CI/CD": ["Git"],
    "GitHub Actions": ["Git", "CI/CD"],
    "TypeScript": ["JavaScript"],
}

# Legitimate documentation links. These are official or well-established sources.
RESOURCES: dict[str, list[dict[str, str]]] = {
    "Python": [{"title": "Python tutorial", "url": "https://docs.python.org/3/tutorial/", "type": "documentation"}],
    "JavaScript": [{"title": "JavaScript guide", "url": "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide", "type": "documentation"}],
    "TypeScript": [{"title": "TypeScript handbook", "url": "https://www.typescriptlang.org/docs/handbook/intro.html", "type": "documentation"}],
    "Java": [{"title": "Java tutorials", "url": "https://docs.oracle.com/javase/tutorial/", "type": "documentation"}],
    "C#": [{"title": "C# documentation", "url": "https://learn.microsoft.com/en-us/dotnet/csharp/", "type": "documentation"}],
    "Go": [{"title": "Go tour", "url": "https://go.dev/tour/", "type": "tutorial"}],
    "Rust": [{"title": "Rust book", "url": "https://doc.rust-lang.org/book/", "type": "book"}],
    "SQL": [{"title": "SQL tutorial", "url": "https://www.postgresql.org/docs/current/tutorial-sql.html", "type": "tutorial"}],
    "React": [{"title": "React learn", "url": "https://react.dev/learn", "type": "documentation"}],
    "Next.js": [{"title": "Next.js docs", "url": "https://nextjs.org/docs", "type": "documentation"}],
    "Vue.js": [{"title": "Vue guide", "url": "https://vuejs.org/guide/introduction.html", "type": "documentation"}],
    "Angular": [{"title": "Angular docs", "url": "https://angular.dev/overview", "type": "documentation"}],
    "Node.js": [{"title": "Node.js learn", "url": "https://nodejs.org/en/learn", "type": "documentation"}],
    "Django": [{"title": "Django tutorial", "url": "https://docs.djangoproject.com/en/stable/intro/tutorial01/", "type": "tutorial"}],
    "Flask": [{"title": "Flask quickstart", "url": "https://flask.palletsprojects.com/en/stable/quickstart/", "type": "documentation"}],
    "FastAPI": [{"title": "FastAPI tutorial", "url": "https://fastapi.tiangolo.com/tutorial/", "type": "tutorial"}],
    "Spring Boot": [{"title": "Spring guides", "url": "https://spring.io/guides", "type": "guides"}],
    "PostgreSQL": [{"title": "PostgreSQL tutorial", "url": "https://www.postgresql.org/docs/current/tutorial.html", "type": "tutorial"}],
    "MongoDB": [{"title": "MongoDB manual", "url": "https://www.mongodb.com/docs/manual/", "type": "documentation"}],
    "Redis": [{"title": "Redis docs", "url": "https://redis.io/docs/latest/", "type": "documentation"}],
    "Docker": [{"title": "Docker get started", "url": "https://docs.docker.com/get-started/", "type": "tutorial"}],
    "Kubernetes": [{"title": "Kubernetes tutorials", "url": "https://kubernetes.io/docs/tutorials/", "type": "tutorials"}],
    "Terraform": [{"title": "Terraform tutorials", "url": "https://developer.hashicorp.com/terraform/tutorials", "type": "tutorials"}],
    "AWS": [{"title": "AWS documentation", "url": "https://docs.aws.amazon.com/", "type": "documentation"}],
    "Azure": [{"title": "Azure docs", "url": "https://learn.microsoft.com/en-us/azure/", "type": "documentation"}],
    "Google Cloud": [{"title": "Google Cloud docs", "url": "https://cloud.google.com/docs", "type": "documentation"}],
    "Git": [{"title": "Pro Git book", "url": "https://git-scm.com/book/en/v2", "type": "book"}],
    "Machine Learning": [{"title": "Scikit-learn user guide", "url": "https://scikit-learn.org/stable/user_guide.html", "type": "documentation"}],
    "Deep Learning": [{"title": "Deep learning book", "url": "https://www.deeplearningbook.org/", "type": "book"}],
    "Large Language Models": [{"title": "Hugging Face course", "url": "https://huggingface.co/learn", "type": "course"}],
    "PyTorch": [{"title": "PyTorch tutorials", "url": "https://pytorch.org/tutorials/", "type": "tutorials"}],
    "TensorFlow": [{"title": "TensorFlow tutorials", "url": "https://www.tensorflow.org/tutorials", "type": "tutorials"}],
}

CATEGORY_RESOURCES: dict[str, list[dict[str, str]]] = {
    "Programming Language": [{"title": "MDN web docs", "url": "https://developer.mozilla.org/", "type": "documentation"}],
    "Frontend": [{"title": "MDN web docs", "url": "https://developer.mozilla.org/", "type": "documentation"}],
    "Backend": [{"title": "MDN web docs", "url": "https://developer.mozilla.org/", "type": "documentation"}],
    "Database": [{"title": "Database fundamentals", "url": "https://www.postgresql.org/docs/current/", "type": "documentation"}],
    "Data & Analytics": [{"title": "Kaggle learn", "url": "https://www.kaggle.com/learn", "type": "course"}],
    "AI & ML": [{"title": "Hugging Face learn", "url": "https://huggingface.co/learn", "type": "course"}],
    "Cloud & DevOps": [{"title": "Cloud provider documentation", "url": "https://docs.aws.amazon.com/", "type": "documentation"}],
    "Testing": [{"title": "Software testing guide", "url": "https://martinfowler.com/testing/", "type": "article"}],
    "Security": [{"title": "OWASP", "url": "https://owasp.org/", "type": "documentation"}],
    "Tools & Practice": [{"title": "GitHub docs", "url": "https://docs.github.com/", "type": "documentation"}],
    "Soft Skills": [{"title": "Communication skills", "url": "https://www.skillsyouneed.com/", "type": "article"}],
}

ESTIMATED_HOURS: dict[str, int] = {
    "Python": 40,
    "JavaScript": 40,
    "TypeScript": 24,
    "Java": 50,
    "SQL": 20,
    "React": 30,
    "Docker": 20,
    "Kubernetes": 30,
    "AWS": 40,
    "Git": 8,
    "Machine Learning": 60,
    "Deep Learning": 60,
    "Data Analysis": 30,
    "Excel": 12,
}


def _skill_names(skills: set[int], db: Session) -> set[str]:
    return {s.canonical_name for s in db.query(Skill).filter(Skill.id.in_(skills)).all()}


def _topological_order(items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    name_to_item = {item["skill_name"]: item for item in items}
    ordered: list[dict[str, Any]] = []
    visited: set[str] = set()
    visiting: set[str] = set()

    def visit(name: str) -> None:
        if name in visited or name not in name_to_item:
            return
        if name in visiting:
            return
        visiting.add(name)
        for prerequisite in name_to_item[name].get("prerequisites", []):
            visit(prerequisite)
        visiting.discard(name)
        visited.add(name)
        ordered.append(name_to_item[name])

    for item in sorted(items, key=lambda x: (-x["priority_score"], x["skill_name"])):
        visit(item["skill_name"])
    # Append any item not visited (should not happen).
    for item in items:
        if item["skill_name"] not in visited:
            ordered.append(item)
    for index, item in enumerate(ordered, start=1):
        item["roadmap_order"] = index
    return ordered


def generate_roadmap(db: Session, target: CareerTarget, user_id: int) -> list[dict[str, Any]]:
    """Generate roadmap items from the current gap analysis for one target."""
    result = analyse_gap(db, target, user_id)
    skill_ids = {item["skill_id"] for item in result["missing"] + result["insufficient"]}
    skills = {s.id: s for s in db.query(Skill).filter(Skill.id.in_(skill_ids)).all()} if skill_ids else {}
    owned_ids = {us.skill_id for us in db.query(UserSkill).filter(UserSkill.user_id == user_id).all()}

    items: list[dict[str, Any]] = []
    for gap in result["missing"] + result["insufficient"]:
        skill = skills.get(gap["skill_id"])
        if skill is None:
            continue
        difficulty = skill.difficulty
        stage = STAGE_BY_DIFFICULTY.get(difficulty, "intermediate")
        prerequisites = [name for name in PREREQUISITES.get(skill.canonical_name, []) if name in _all_skill_names(db)]
        # If a prerequisite is itself missing, the current skill should not start before it.
        missing_names = {g["skill_name"] for g in result["missing"] + result["insufficient"]}
        if any(prerequisite in missing_names for prerequisite in prerequisites):
            if stage == "beginner":
                stage = "intermediate"
        resources = RESOURCES.get(skill.canonical_name) or CATEGORY_RESOURCES.get(skill.category) or []
        estimated_hours = ESTIMATED_HOURS.get(skill.canonical_name)
        milestones = [
            f"Understand the core concepts of {skill.canonical_name}.",
            f"Complete a small exercise or tutorial using {skill.canonical_name}.",
            f"Build a small project that uses {skill.canonical_name} and review it.",
        ]
        project = f"Build a small, realistic project that demonstrates {skill.canonical_name}."
        items.append({
            "skill_id": skill.id,
            "skill_name": skill.canonical_name,
            "priority": gap["priority"] or "medium",
            "status": "todo",
            "stage": stage,
            "prerequisites": prerequisites,
            "estimated_hours": estimated_hours,
            "resources": resources,
            "milestones": milestones,
            "project": project,
            "notes": gap["explanation"],
            "priority_score": gap["priority_score"],
            "tier": gap["tier"],
            "gap_level": gap["gap_level"],
        })

    return _topological_order(items)


def _all_skill_names(db: Session) -> set[str]:
    return {name for (name,) in db.query(Skill.canonical_name).all()}
