"""Synthetic sample job-market dataset for SkillCurrent.

Every listing produced here is SYNTHETIC and is labelled `is_sample=True`
together with source "SkillCurrent Synthetic Sample". It exists so the platform
has data before a licensed dataset or permitted API source is configured.
No live market statistic is fabricated with it: the UI always shows the sample
size, the source and the date range next to each result.
"""
from __future__ import annotations

import random
from dataclasses import dataclass
from datetime import date, timedelta

COMPANIES = [
    "Northwind Labs", "BluePeak Systems", "Vertex Analytics", "Lumen Software",
    "Orbit Payments", "Craftline Digital", "Helio Health Tech", "DataForge Ltd",
    "Quanta Retail", "Silverline Cloud", "Meridian Fintech", "Pinewood EdTech",
    "Atlas Mobility", "Nimbus Commerce", "Tessera Media", "Ironbridge Logistics",
]

LOCATIONS = ["Bengaluru, IN", "Hyderabad, IN", "Pune, IN", "Mumbai, IN", "Chennai, IN",
             "Delhi NCR, IN", "Remote, IN", "Berlin, DE", "London, UK", "Singapore, SG"]

EXPERIENCE = ["intern", "entry", "mid", "senior", "lead"]
EMPLOYMENT = ["Full-time", "Full-time", "Full-time", "Contract", "Internship", "Part-time"]

TITLES: dict[str, list[str]] = {
    "Java Developer": ["Java Developer", "Java Backend Engineer", "Senior Java Developer"],
    "Python Developer": ["Python Developer", "Python Backend Engineer"],
    "Full Stack Developer": ["Full Stack Developer", "Full Stack Engineer", "MERN Stack Developer"],
    "Frontend Developer": ["Frontend Developer", "React Developer", "UI Developer", "Frontend Engineer"],
    "Backend Developer": ["Backend Developer", "Backend Engineer", "Node.js Developer"],
    "Data Analyst": ["Data Analyst", "Business Intelligence Analyst", "Analytics Analyst"],
    "Data Scientist": ["Data Scientist", "Applied Data Scientist"],
    "Machine Learning Engineer": ["Machine Learning Engineer", "ML Engineer", "AI Engineer"],
    "Data Engineer": ["Data Engineer", "Analytics Engineer", "ETL Developer"],
    "DevOps Engineer": ["DevOps Engineer", "Site Reliability Engineer", "Cloud Platform Engineer"],
    "Mobile Developer": ["Android Developer", "iOS Developer", "Flutter Developer"],
    "QA Engineer": ["QA Engineer", "Test Automation Engineer", "SDET"],
    "Security Engineer": ["Security Engineer", "Application Security Engineer"],
}

# Core skills per role: (skill, probability)
CORE: dict[str, list[tuple[str, float]]] = {
    "Java Developer": [("Java", 0.98), ("Spring Boot", 0.84), ("REST API", 0.78), ("SQL", 0.8),
                       ("Git", 0.85), ("Microservices", 0.45), ("Unit Testing", 0.55)],
    "Python Developer": [("Python", 0.98), ("Django", 0.48), ("FastAPI", 0.36), ("SQL", 0.72),
                         ("REST API", 0.7), ("Git", 0.82), ("Unit Testing", 0.5)],
    "Full Stack Developer": [("JavaScript", 0.88), ("React", 0.8), ("Node.js", 0.7), ("TypeScript", 0.6),
                             ("HTML", 0.72), ("CSS", 0.7), ("REST API", 0.66), ("SQL", 0.6), ("Git", 0.86)],
    "Frontend Developer": [("JavaScript", 0.92), ("React", 0.78), ("HTML", 0.9), ("CSS", 0.88),
                           ("TypeScript", 0.55), ("Tailwind CSS", 0.3), ("Web Accessibility", 0.22), ("Git", 0.8)],
    "Backend Developer": [("Python", 0.5), ("Node.js", 0.55), ("REST API", 0.86), ("SQL", 0.82),
                          ("PostgreSQL", 0.45), ("Docker", 0.4), ("Git", 0.85), ("Microservices", 0.4)],
    "Data Analyst": [("SQL", 0.97), ("Excel", 0.8), ("Power BI", 0.55), ("Tableau", 0.45),
                     ("Data Visualization", 0.6), ("Statistics", 0.5), ("Python", 0.45), ("Data Cleaning", 0.5)],
    "Data Scientist": [("Python", 0.96), ("Machine Learning", 0.86), ("Pandas", 0.8), ("Scikit-learn", 0.66),
                       ("SQL", 0.7), ("Statistics", 0.72), ("Data Visualization", 0.5), ("Feature Engineering", 0.4)],
    "Machine Learning Engineer": [("Python", 0.97), ("Machine Learning", 0.85), ("PyTorch", 0.5),
                                  ("TensorFlow", 0.45), ("MLOps", 0.35), ("Docker", 0.55), ("AWS", 0.5),
                                  ("Model Evaluation", 0.45), ("SQL", 0.45)],
    "Data Engineer": [("Python", 0.85), ("SQL", 0.95), ("ETL", 0.8), ("Apache Airflow", 0.45),
                      ("Apache Spark", 0.4), ("Snowflake", 0.35), ("Data Warehousing", 0.5), ("AWS", 0.45)],
    "DevOps Engineer": [("Docker", 0.92), ("Kubernetes", 0.8), ("AWS", 0.72), ("CI/CD", 0.78),
                        ("Linux", 0.8), ("Terraform", 0.5), ("Bash", 0.55), ("Prometheus", 0.3)],
    "Mobile Developer": [("Kotlin", 0.4), ("Swift", 0.3), ("Flutter", 0.25), ("React Native", 0.3),
                         ("REST API", 0.6), ("Git", 0.8), ("Android", 0.35)],
    "QA Engineer": [("Test Automation", 0.85), ("Selenium", 0.55), ("Postman", 0.6), ("Cypress", 0.3),
                    ("SQL", 0.4), ("Jira", 0.6), ("Python", 0.4)],
    "Security Engineer": [("OWASP", 0.7), ("OWASP", 0.2), ("Encryption", 0.5), ("IAM", 0.45),
                          ("Penetration Testing", 0.35), ("Linux", 0.7), ("Docker", 0.45)],
}

# Skills whose probability changes over the 12 sample months.
GROWING: dict[str, float] = {  # base probability at oldest month; grows by ~0.05 per month
    "Generative AI": 0.02, "Large Language Models": 0.02, "Kubernetes": 0.28,
    "TypeScript": 0.25, "dbt": 0.01, "Prompt Engineering": 0.0, "MLOps": 0.08,
    "Retrieval Augmented Generation": 0.0, "Terraform": 0.2, "FastAPI": 0.15,
}
DECLINING: dict[str, float] = {  # base probability at oldest month; falls by ~0.04 per month
    "jQuery": 0.5, "Angular": 0.36, "PHP": 0.3, "Jenkins": 0.3, "Selenium": 0.42,
}

# Which roles realistically mention a trend skill, so the sample stays coherent.
AFFINITY: dict[str, set[str]] = {
    "Generative AI": {"Data Scientist", "Machine Learning Engineer", "Python Developer", "Full Stack Developer"},
    "Large Language Models": {"Data Scientist", "Machine Learning Engineer", "Python Developer"},
    "Prompt Engineering": {"Data Scientist", "Machine Learning Engineer"},
    "Retrieval Augmented Generation": {"Data Scientist", "Machine Learning Engineer", "Python Developer"},
    "MLOps": {"Machine Learning Engineer", "Data Scientist", "DevOps Engineer"},
    "Kubernetes": {"DevOps Engineer", "Backend Developer", "Java Developer"},
    "Terraform": {"DevOps Engineer", "Backend Developer"},
    "TypeScript": {"Full Stack Developer", "Frontend Developer"},
    "dbt": {"Data Engineer", "Data Analyst"},
    "FastAPI": {"Python Developer", "Backend Developer"},
    "jQuery": {"Frontend Developer", "Full Stack Developer"},
    "Angular": {"Frontend Developer", "Full Stack Developer"},
    "PHP": {"Backend Developer", "Full Stack Developer"},
    "Jenkins": {"DevOps Engineer", "QA Engineer"},
    "Selenium": {"QA Engineer"},
}

SENTENCE_TEMPLATES = [
    "{company} is hiring a {title} to work on our {domain} platform.",
    "You will design and build features with a small cross-functional team.",
    "We work in short delivery cycles with a supportive engineering culture.",
    "The role reports to the engineering manager and works closely with product.",
    "You will improve reliability, investigate production issues and share findings with the team.",
    "This position is {employment} based in {location}.",
]

SKILL_SENTENCE = "Required skills: {skills}."
BONUS_SENTENCE = "Nice to have: {skills}."
HIRING_SENTENCE = "We ask for {years} of relevant experience and a degree in computer science or a related field."

DOMAINS = {
    "Java Developer": ["payments", "logistics", "insurance"],
    "Python Developer": ["automation", "fintech", "health data"],
    "Full Stack Developer": ["commerce", "education", "travel"],
    "Frontend Developer": ["media", "retail", "design systems"],
    "Backend Developer": ["marketplace", "banking", "SaaS"],
    "Data Analyst": ["retail analytics", "marketing analytics", "operations"],
    "Data Scientist": ["recommendation", "risk scoring", "customer insights"],
    "Machine Learning Engineer": ["search", "fraud detection", "personalisation"],
    "Data Engineer": ["data platform", "analytics infrastructure", "reporting"],
    "DevOps Engineer": ["cloud infrastructure", "developer platform", "observability"],
    "Mobile Developer": ["consumer app", "field operations", "loyalty"],
    "QA Engineer": ["release quality", "test automation", "product quality"],
    "Security Engineer": ["application security", "identity", "threat detection"],
}


@dataclass
class SampleJob:
    external_id: str
    title: str
    company: str
    location: str
    description: str
    posted_at: date
    experience_level: str
    employment_type: str
    role: str


def _skill_probability(skill: str, month_index: int) -> float | None:
    """Probability for a growth/decline skill at a given month (0 = oldest)."""
    if skill in GROWING:
        base = GROWING[skill]
        return min(0.85, base + 0.05 * month_index)
    if skill in DECLINING:
        base = DECLINING[skill]
        return max(0.0, base - 0.04 * month_index)
    return None


def generate_sample_jobs(*, months: int = 12, per_month: int = 20, seed: int = 20261212,
                         today: date | None = None) -> list[SampleJob]:
    """Build a deterministic synthetic job dataset spread over `months` months."""
    rng = random.Random(seed)
    today = today or date.today()
    roles = list(TITLES.keys())
    jobs: list[SampleJob] = []
    counter = 0
    for month_index in range(months):
        month_offset = months - 1 - month_index
        first_of_month = (today.replace(day=1) - timedelta(days=month_offset * 30))
        first_of_month = first_of_month.replace(day=1)
        for _ in range(per_month):
            role = rng.choice(roles)
            title = rng.choice(TITLES[role])
            company = rng.choice(COMPANIES)
            location = rng.choice(LOCATIONS)
            experience = rng.choices(EXPERIENCE, weights=[8, 26, 38, 20, 8])[0]
            employment = rng.choice(EMPLOYMENT)

            chosen: list[str] = []
            core = list({s for s, _ in CORE[role]})
            core_probs = dict(CORE[role])
            for skill in core:
                if rng.random() < core_probs.get(skill, 0.4):
                    chosen.append(skill)
            for skill in [*GROWING, *DECLINING]:
                if role not in AFFINITY.get(skill, set()):
                    continue
                prob = _skill_probability(skill, month_index)
                if prob and rng.random() < prob:
                    chosen.append(skill)
            # role-appropriate optional skills keep the text coherent
            for skill, prob in CORE[rng.choice(roles)]:
                if rng.random() < prob * 0.08:
                    chosen.append(skill)
            chosen = list(dict.fromkeys(chosen))
            if not chosen:
                chosen = [core[0]]

            split = max(1, int(len(chosen) * 0.75))
            main_skills = ", ".join(chosen[:split])
            bonus = ", ".join(chosen[split:])
            years = {"intern": "0-1 year", "entry": "1-2 years", "mid": "3-4 years",
                     "senior": "5-7 years", "lead": "8+ years"}[experience]

            lines = [
                rng.choice(SENTENCE_TEMPLATES).format(
                    company=company, title=title, domain=rng.choice(DOMAINS[role]),
                    employment=employment, location=location,
                ),
                SENTENCE_TEMPLATES[1], SENTENCE_TEMPLATES[2], SENTENCE_TEMPLATES[4],
                SKILL_SENTENCE.format(skills=main_skills),
            ]
            if bonus:
                lines.append(BONUS_SENTENCE.format(skills=bonus))
            lines.append(HIRING_SENTENCE.format(years=years))
            lines.append(SENTENCE_TEMPLATES[5].format(employment=employment, location=location))
            # drop repeated sentences so each description reads naturally
            lines = list(dict.fromkeys(lines))

            day = rng.randint(0, 27)
            posted = first_of_month + timedelta(days=day)
            if posted > today:
                posted = today
            counter += 1
            jobs.append(
                SampleJob(
                    external_id=f"SAMPLE-{counter:05d}",
                    title=title,
                    company=company,
                    location=location,
                    description="\n".join(lines),
                    posted_at=posted,
                    experience_level=experience,
                    employment_type=employment,
                    role=role,
                )
            )
    return jobs
