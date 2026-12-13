"""Generate an independent labelled evaluation dataset for skill extraction.

Run from the backend directory:
    PYTHONPATH=. .venv/Scripts/python.exe scripts/generate_eval_dataset.py
"""
from __future__ import annotations

import json
import random
from pathlib import Path

from app.nlp.taxonomy import SKILLS

random.seed(20261213)
OUT = Path(__file__).resolve().parents[1] / "tests" / "fixtures" / "eval_jobs.json"

SKILL_NAMES = [s.name for s in SKILLS]
SPECS = {s.name: s for s in SKILLS}

DOMAINS = ["commerce", "platform", "product", "engineering", "technology"]
DISTRACTORS = [
    "We will go to market in Q3 and need a product-minded engineer.",
    "You may react to incidents quickly, but no specific framework is required.",
    "Strong verbal and written abilities are expected.",
    "The role involves leading teams and managing delivery.",
    "We need someone who can design scalable systems and solve business problems.",
    "Experience with cloud-based platforms is a plus but not required.",
    "You will work across time zones and adjust to change.",
]


def alias_for(name: str) -> str:
    spec = SPECS[name]
    choices = [name] + list(spec.aliases) + list(spec.weak)
    # Prefer a non-canonical alias sometimes, but keep it usable as text.
    usable = [a for a in choices if a and len(a) >= 2]
    return random.choice(usable) if usable and random.random() < 0.35 else name


def make_example(skills: list[str], use_aliases: bool = False) -> dict:
    rendered = [alias_for(s) if use_aliases else s for s in skills]
    # Capitalise aliases that are weak/abbreviations when needed.
    rendered = [r if r[0].isupper() or len(r) <= 3 else r for r in rendered]
    skill_text = ", ".join(rendered)
    lines = [
        f"We are hiring a software engineer to join our {random.choice(DOMAINS)} team.",
        f"Required skills: {skill_text}.",
    ]
    if random.random() < 0.7:
        lines.append(f"You will build features with {random.choice(rendered)} and work with data.")
    if random.random() < 0.4:
        lines.append(random.choice(DISTRACTORS))
    lines.append("We ask for relevant experience and a degree in a related field.")
    return {"text": " ".join(lines), "expected": sorted(skills)}


examples: list[dict] = []

# Standard examples
for _ in range(200):
    k = random.randint(2, 6)
    skills = random.sample(SKILL_NAMES, k)
    examples.append(make_example(skills, use_aliases=False))

# Alias-heavy examples
for _ in range(50):
    k = random.randint(2, 5)
    skills = random.sample(SKILL_NAMES, k)
    examples.append(make_example(skills, use_aliases=True))

# Distractor / no-skill examples
for _ in range(50):
    text = " ".join(random.sample(DISTRACTORS, 3)) + " " + random.choice(DISTRACTORS)
    examples.append({"text": text, "expected": []})

# Edge-case regression examples (explicit)
edge_cases = [
    {"text": "We need strong communication skills and language proficiency.", "expected": ["Communication"]},
    {"text": "You will react to incidents and go to market with the team.", "expected": []},
    {"text": "Experience with Java, JavaScript and React Native is required.", "expected": ["Java", "JavaScript", "React Native"]},
    {"text": "Looking for R programming and Python for data analysis.", "expected": ["R Programming", "Python", "Data Analysis"]},
    {"text": "We use ML, NLP and AI to build LLM applications.", "expected": ["Machine Learning", "Natural Language Processing", "Artificial Intelligence", "Large Language Models"]},
]
examples.extend(edge_cases)

random.shuffle(examples)
OUT.write_text(json.dumps(examples, indent=2, ensure_ascii=False), encoding="utf-8")
print(f"Wrote {len(examples)} examples to {OUT}")