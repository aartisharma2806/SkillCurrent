"""Evaluate skill extraction against a labelled dataset.

Usage:
    cd backend
    PYTHONPATH=. .venv/Scripts/python.exe scripts/evaluate_extraction.py [path]
"""
from __future__ import annotations

import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

from app.nlp.extractor import extract_skills
from app.nlp.taxonomy import SKILLS

ROOT = Path(__file__).resolve().parents[1]
DEFAULT = ROOT / "tests" / "fixtures" / "eval_jobs.json"


def main() -> None:
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT
    data = json.loads(path.read_text(encoding="utf-8"))
    category_of = {s.name: s.category for s in SKILLS}

    tp = fp = fn = 0
    cat_stats: dict[str, Counter] = defaultdict(Counter)
    fp_counter: Counter = Counter()
    fn_counter: Counter = Counter()
    method_counter: Counter = Counter()

    for item in data:
        predicted = {r.skill_name for r in extract_skills(item["text"])}
        expected = set(item["expected"])
        for name in predicted & expected:
            tp += 1
            cat_stats[category_of.get(name, "Unknown")]["tp"] += 1
        for name in predicted - expected:
            fp += 1
            fp_counter[name] += 1
            cat_stats[category_of.get(name, "Unknown")]["fp"] += 1
        for name in expected - predicted:
            fn += 1
            fn_counter[name] += 1
            cat_stats[category_of.get(name, "Unknown")]["fn"] += 1
        for r in extract_skills(item["text"]):
            method_counter[r.method] += 1

    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0

    print(f"Dataset: {path} ({len(data)} examples)")
    print(f"Overall: precision={precision:.4f} recall={recall:.4f} f1={f1:.4f} "
          f"(tp={tp} fp={fp} fn={fn})")
    print("\nBy category:")
    for category in sorted(cat_stats):
        c = cat_stats[category]
        ctp, cfp, cfn = c["tp"], c["fp"], c["fn"]
        cp = ctp / (ctp + cfp) if ctp + cfp else 0.0
        cr = ctp / (ctp + cfn) if ctp + cfn else 0.0
        cf1 = 2 * cp * cr / (cp + cr) if cp + cr else 0.0
        print(f"  {category:28s} P={cp:.3f} R={cr:.3f} F1={cf1:.3f} "
              f"(tp={ctp} fp={cfp} fn={cfn})")
    print("\nTop false positives:")
    for name, count in fp_counter.most_common(15):
        print(f"  {name}: {count}")
    print("\nTop false negatives:")
    for name, count in fn_counter.most_common(15):
        print(f"  {name}: {count}")
    print("\nMethod counts:", dict(method_counter))


if __name__ == "__main__":
    main()