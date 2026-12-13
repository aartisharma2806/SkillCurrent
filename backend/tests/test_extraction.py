"""Skill extraction quality: precision, recall, F1 on a hand-labelled set."""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from app.nlp.extractor import clean_text, extract_skills, normalise_phrase

FIXTURE = Path(__file__).parent / "fixtures" / "labeled_jobs.json"


def _load_fixture() -> list[dict]:
    return json.loads(FIXTURE.read_text(encoding="utf-8"))


def _metrics() -> dict:
    tp = fp = fn = 0
    per_item = []
    for item in _load_fixture():
        predicted = {r.skill_name for r in extract_skills(item["text"])}
        expected = set(item["expected"])
        tp += len(predicted & expected)
        fp += len(predicted - expected)
        fn += len(expected - predicted)
        per_item.append({"text": item["text"][:48], "predicted": sorted(predicted), "expected": sorted(expected)})
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return {"precision": precision, "recall": recall, "f1": f1, "items": per_item, "tp": tp, "fp": fp, "fn": fn}


def test_extraction_quality_meets_threshold():
    metrics = _metrics()
    print(f"\nSkill extraction: precision={metrics['precision']:.3f} "
          f"recall={metrics['recall']:.3f} f1={metrics['f1']:.3f} "
          f"(tp={metrics['tp']} fp={metrics['fp']} fn={metrics['fn']})")
    for item in metrics["items"]:
        missing = set(item["expected"]) - set(item["predicted"])
        extra = set(item["predicted"]) - set(item["expected"])
        if missing or extra:
            print(f"  {item['text']!r} missing={sorted(missing)} extra={sorted(extra)}")
    assert metrics["precision"] >= 0.85
    assert metrics["recall"] >= 0.85
    assert metrics["f1"] >= 0.85


def test_spec_example():
    text = ("Looking for a Java developer with experience in Spring Boot, REST APIs, PostgreSQL, "
            "Docker, Git and cloud technologies.")
    names = {r.skill_name for r in extract_skills(text)}
    assert {"Java", "Spring Boot", "REST API", "PostgreSQL", "Docker", "Git", "Cloud Computing"} <= names


def test_weak_alias_requires_capitalisation():
    assert "React" not in {r.skill_name for r in extract_skills("You will react to incidents quickly.")}
    assert "React" in {r.skill_name for r in extract_skills("We build with React and Redux.")}


def test_alias_normalisation():
    cases = {
        "JS": "JavaScript",
        "ReactJS": "React",
        "Postgres": "PostgreSQL",
        "ML": "Machine Learning",
        "k8s": "Kubernetes",
        "py": "Python",
        "golang": "Go",
    }
    for alias, canonical in cases.items():
        assert normalise_phrase(alias) == canonical


def test_different_technologies_are_not_merged():
    names = {r.skill_name for r in extract_skills("Experience with Java, JavaScript and React Native is required.")}
    assert {"Java", "JavaScript"} <= names
    assert "React Native" in names
    assert "React" not in names


def test_duplicate_mentions_are_collapsed():
    text = "Python. Python. We use Python daily. Strong Python skills."
    results = extract_skills(text)
    assert [r.skill_name for r in results].count("Python") == 1


def test_confidence_bounds_and_methods():
    for result in extract_skills("Java, Spring Boot, Docker and AWS are required."):
        assert 0.0 < result.confidence <= 1.0
        assert result.method in {"spacy_phrase", "dictionary", "fuzzy_similarity"}


def test_clean_text_removes_markup():
    cleaned = clean_text("<p>We need <b>Python</b></p>\r\n\r\n<p>and SQL</p>")
    assert "<" not in cleaned
    assert "\r" not in cleaned
    assert "Python" in cleaned


def test_empty_text():
    assert extract_skills("") == []


@pytest.mark.parametrize("phrase", ["JS", "ReactJS", "Postgres", "k8s"])
def test_normalisation_is_idempotent(phrase: str):
    canonical = normalise_phrase(phrase)
    assert canonical is not None
    assert normalise_phrase(canonical) == canonical
