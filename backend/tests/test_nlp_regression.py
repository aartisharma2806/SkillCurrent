"""Regression tests for NLP skill extraction.

These cases guard against errors that were fixed during development:
partial-word false positives, capitalisation rules and alias collisions.
"""
from __future__ import annotations

from app.nlp.extractor import extract_skills, normalise_phrase


def names(text: str) -> set[str]:
    return {r.skill_name for r in extract_skills(text)}


def test_language_does_not_match_r_programming():
    assert "R Programming" not in names("We need strong language skills and clear communication.")
    assert "R Programming" not in names("Language proficiency is required.")


def test_react_requires_capitalisation_and_context():
    assert "React" not in names("You will react to incidents quickly.")
    assert "React" in names("We build the UI with React and Redux.")


def test_go_requires_context():
    assert "Go" not in names("We will go to market in Q3.")
    assert "Go" in names("Backend services are written in Go and gRPC.")


def test_java_and_javascript_are_distinct():
    result = names("Experience with Java, JavaScript and React Native is required.")
    assert {"Java", "JavaScript", "React Native"} <= result
    assert "React" not in result


def test_partial_word_does_not_create_false_skill():
    # "Optimization" alone must not become "Performance Optimization"
    # when it is part of a different skill phrase.
    assert "Performance Optimization" not in names("Required skills: Cost Optimization, Risk Management.")


def test_stakeholder_management_not_communication():
    result = names("Required skills: Stakeholder Management.")
    assert "Stakeholder Management" in result
    assert "Stakeholder Communication" not in result


def test_api_testing_not_postman():
    result = names("Required skills: API Testing.")
    assert "API Testing" in result
    assert "Postman" not in result


def test_swift_and_swiftui_are_distinct():
    assert "Swift" in names("We build iOS apps with Swift.")
    assert "SwiftUI" in names("We build iOS apps with SwiftUI.")
    result = names("We build iOS apps with SwiftUI.")
    assert "Swift" not in result


def test_confidence_method_phrase_preserved():
    results = extract_skills("Java, Spring Boot, Docker and AWS are required.")
    assert results
    for item in results:
        assert item.method in {"spacy_phrase", "dictionary", "fuzzy_similarity"}
        assert item.original_phrase
        assert 0.0 < item.confidence <= 1.0


def test_normalise_phrase_handles_aliases():
    assert normalise_phrase("Postgres") == "PostgreSQL"
    assert normalise_phrase("k8s") == "Kubernetes"
    assert normalise_phrase("py") == "Python"


def test_eval_dataset_has_at_least_200_examples():
    import json
    from pathlib import Path
    path = Path(__file__).parent / "fixtures" / "eval_jobs.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    assert len(data) >= 200
    assert all("text" in item and "expected" in item for item in data)


def test_eval_dataset_quality_threshold():
    import json
    from pathlib import Path
    from app.nlp.extractor import extract_skills
    path = Path(__file__).parent / "fixtures" / "eval_jobs.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    tp = fp = fn = 0
    for item in data:
        predicted = {r.skill_name for r in extract_skills(item["text"])}
        expected = set(item["expected"])
        tp += len(predicted & expected)
        fp += len(predicted - expected)
        fn += len(expected - predicted)
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    assert precision >= 0.80
    assert recall >= 0.80
    assert f1 >= 0.80