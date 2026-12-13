"""Skill extraction and normalisation.

Pipeline stages
1. clean_text        – strip HTML/boilerplate and normalise whitespace
2. phrase matching   – spaCy PhraseMatcher (dictionary) with a regex fallback
3. semantic/fuzzy    – character n-gram TF-IDF similarity for near-miss aliases
4. normalise         – alias -> canonical skill, one row per skill per listing
5. confidence        – transparent score per extraction method
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from functools import lru_cache

from .taxonomy import SKILLS, SkillSpec

TAG_RE = re.compile(r"<[^>]+>")
WS_RE = re.compile(r"[ \t\u00a0]+")
BOILERPLATE_RE = re.compile(
    r"(equal opportunity employer.*|apply now.*|click here.*|about us:.*)$", re.IGNORECASE | re.DOTALL
)
CANDIDATE_RE = re.compile(r"\b(?:[A-Z][A-Za-z0-9+#.\-]{2,}|[A-Z]{2,6})\b")

CONTEXT_SENSITIVE = {"Go", "C", "C++", "R Programming", "React"}
FUZZY_STOPWORDS = {
    "language", "experience", "requirements", "responsibilities", "candidate", "team",
    "skills", "knowledge", "ability", "work", "role", "position", "company", "job",
    "description", "location", "salary", "benefits", "equal", "opportunity", "employer",
    "apply", "application", "resume", "cover", "letter", "interview", "hiring",
}


def _context_rejected(spec: SkillSpec, phrase: str, text: str, start: int, end: int) -> bool:
    """Reject ambiguous skills that appear in an unrelated context."""
    if spec.name not in CONTEXT_SENSITIVE:
        return False
    prefix = text[max(0, start - 30):start]
    suffix = text[end:end + 20]
    if spec.name in {"Go", "React"} and re.match(r"\s+to\b", suffix, re.IGNORECASE):
        return True
    if not re.search(
        r"(?:skills?|experience|knowledge|proficiency|familiar|using|used|use|with|in|and|or|,|:|\(|\[|/|\n|^|\.)\s*$",
        prefix,
        re.IGNORECASE,
    ):
        return True
    if spec.name == "R Programming" and phrase.strip().lower() == "r":
        if not re.match(
            r"\s*(?:programming|language|studio|stats|,|and|or|\.|for|is)\b",
            suffix,
            re.IGNORECASE,
        ):
            return True
    return False


def clean_text(text: str) -> str:
    """Remove HTML, control characters and repeated whitespace."""
    if not text:
        return ""
    text = TAG_RE.sub(" ", text)
    text = text.replace("\r", "\n").replace("\u2022", " ")
    text = "".join(ch if ch.isprintable() or ch == "\n" else " " for ch in text)
    text = WS_RE.sub(" ", text)
    lines = [line.strip() for line in text.split("\n")]
    cleaned = "\n".join(line for line in lines if line)
    cleaned = BOILERPLATE_RE.sub("", cleaned)
    return cleaned.strip()


@dataclass
class Extracted:
    skill_name: str
    original_phrase: str
    confidence: float
    method: str


def _build_patterns() -> list[tuple[SkillSpec, re.Pattern[str]]]:
    """Compile one regex per skill phrase, longest phrase overall first."""
    entries: list[tuple[int, SkillSpec, re.Pattern[str]]] = []
    for spec in SKILLS:
        for phrase in set(spec.all_phrases):
            escaped = re.escape(phrase).replace(r"\ ", r"[\s\-]+")
            pattern = re.compile(rf"(?<![A-Za-z0-9+#]){escaped}(?![A-Za-z0-9+#])", re.IGNORECASE)
            entries.append((len(phrase), spec, pattern))
    entries.sort(key=lambda item: -item[0])
    return [(spec, pattern) for _, spec, pattern in entries]


@lru_cache(maxsize=1)
def _regex_patterns() -> list[tuple[SkillSpec, re.Pattern[str]]]:
    return _build_patterns()


@lru_cache(maxsize=1)
def _spacy_nlp():
    """Load a small spaCy pipeline if it is installed. Returns None otherwise."""
    try:
        import spacy  # noqa: PLC0415

        try:
            return spacy.load("en_core_web_sm")
        except OSError:
            # No trained pipeline available: use a blank tokenizer-only pipeline.
            return spacy.blank("en")
    except Exception:  # pragma: no cover - spaCy is optional
        return None


@lru_cache(maxsize=1)
def extractor_engine_name() -> str:
    nlp = _spacy_nlp()
    if nlp is None:
        return "dictionary-regex"
    name = nlp.meta.get("name") or ""
    if name.startswith("en_core_web"):
        return f"spacy:{name}+regex"
    return "spacy:tokenizer+regex"


@lru_cache(maxsize=1)
def _phrase_matcher():
    """spaCy PhraseMatcher over lower-cased skill phrases, or None."""
    nlp = _spacy_nlp()
    if nlp is None:
        return None
    try:
        from spacy.matcher import PhraseMatcher  # noqa: PLC0415

        matcher = PhraseMatcher(nlp.vocab, attr="LOWER")
        lookup: dict[int, SkillSpec] = {}
        for spec in SKILLS:
            docs = [nlp.make_doc(phrase) for phrase in sorted(set(spec.all_phrases), key=len, reverse=True)]
            match_id = f"SKILL_{spec.name}"
            matcher.add(match_id, docs)
            lookup[match_id] = spec
        return matcher, lookup, nlp
    except Exception:  # pragma: no cover
        return None


@lru_cache(maxsize=1)
def _fuzzy_index():
    """TF-IDF character n-gram index of aliases for near-miss matching."""
    try:
        from sklearn.feature_extraction.text import TfidfVectorizer  # noqa: PLC0415
        from sklearn.metrics.pairwise import cosine_similarity  # noqa: PLC0415

        vocabulary: list[str] = []
        owners: list[SkillSpec] = []
        for spec in SKILLS:
            for phrase in spec.all_phrases:
                if len(phrase) < 4 or len(phrase.split()) > 2:
                    continue
                vocabulary.append(phrase)
                owners.append(spec)
        vectorizer = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 4), lowercase=True)
        matrix = vectorizer.fit_transform(vocabulary)
        return vectorizer, matrix, owners, cosine_similarity, vocabulary
    except Exception:  # pragma: no cover - scikit-learn is optional
        return None


def _is_weak_only(spec: SkillSpec, phrase: str) -> bool:
    """True when the matched phrase is an ambiguous alias (for example "react")."""
    lowered = phrase.lower()
    return lowered in spec.weak and lowered not in {a.lower() for a in spec.aliases}


def _allowed_by_case(text: str, phrase: str, case_sensitive: bool) -> bool:
    if not case_sensitive:
        return True
    return phrase in text


def extract_skills(text: str, *, enable_fuzzy: bool = True) -> list[Extracted]:
    """Extract and normalise skills from a job description.

    Each returned item has a canonical skill name, the original phrase found,
    a confidence score and the method that produced it.
    """
    cleaned = clean_text(text)
    if not cleaned:
        return []

    found: dict[str, Extracted] = {}
    covered_spans: list[tuple[int, int]] = []

    # --- stage 1: spaCy phrase matcher (longest-first with span de-duplication)
    matcher_pack = _phrase_matcher()
    if matcher_pack is not None:
        matcher, lookup, nlp = matcher_pack
        doc = nlp(cleaned)
        spacy_matches = sorted(matcher(doc), key=lambda m: (m[2] - m[1]), reverse=True)
        for match_id, start, end in spacy_matches:
            label = nlp.vocab.strings[match_id]
            spec = lookup.get(label)
            if spec is None:
                continue
            span = doc[start:end]
            phrase = span.text
            if _is_weak_only(spec, phrase) and not phrase[0].isupper():
                continue
            if _context_rejected(spec, phrase, cleaned, span.start_char, span.end_char):
                continue
            # skip spans already consumed by a longer phrase of another skill
            if any(s <= span.start_char < e for s, e in covered_spans):
                continue
            covered_spans.append((span.start_char, span.end_char))
            multi = len(phrase.split()) > 1
            confidence = 0.99 if multi else 0.96
            if _is_weak_only(spec, phrase):
                confidence = 0.90
            found.setdefault(
                spec.name,
                Extracted(spec.name, phrase, confidence, "spacy_phrase"),
            )

    # --- stage 2: regex dictionary pass (always runs, fills gaps)
    for spec, pattern in _regex_patterns():
        if spec.name in found:
            continue
        for match in pattern.finditer(cleaned):
            phrase = match.group(0)
            weak_only = _is_weak_only(spec, phrase)
            if weak_only and not phrase[0].isupper():
                continue
            if _context_rejected(spec, phrase, cleaned, match.start(), match.end()):
                continue
            if any(s <= match.start() < e for s, e in covered_spans):
                continue
            covered_spans.append((match.start(), match.end()))
            multi = len(phrase.split()) > 1
            confidence = 0.97 if multi else 0.93
            if weak_only:
                confidence = 0.88
            found[spec.name] = Extracted(spec.name, phrase, confidence, "dictionary")
            break

    # --- stage 3: fuzzy matching of unknown capitalised tokens against aliases
    if enable_fuzzy:
        index = _fuzzy_index()
        if index is not None:
            vectorizer, matrix, owners, cosine_similarity, vocabulary = index
            known = {spec.name.lower() for spec in SKILLS}
            candidates: list[str] = []
            for match in CANDIDATE_RE.finditer(cleaned):
                token = match.group(0).strip(".-")
                if len(token) < 4 or token.lower() in known:
                    continue
                if token.lower() in FUZZY_STOPWORDS:
                    continue
                if any(s <= match.start() < e for s, e in covered_spans):
                    continue
                if token in candidates:
                    continue
                candidates.append(token)
            candidates = candidates[:60]
            if candidates:
                vectors = vectorizer.transform([c.lower() for c in candidates])
                sims = cosine_similarity(vectors, matrix)
                for i, token in enumerate(candidates):
                    best = int(sims[i].argmax())
                    score = float(sims[i][best])
                    spec = owners[best]
                    if score < 0.80 or spec.name in found:
                        continue
                    # Guard against unrelated words that share character n-grams
                    # ("Language" scored high against "R Programming"): the token
                    # must start like the alias and have a similar length.
                    alias = vocabulary[best].lower()
                    lowered = token.lower()
                    if len(lowered.split()) != len(alias.split()):
                        continue
                    ratio = len(lowered) / max(len(alias), 1)
                    if lowered[:2] != alias[:2] or not 0.85 <= ratio <= 1.15:
                        continue
                    if score < 0.88:
                        continue
                    found[spec.name] = Extracted(spec.name, token, round(min(score, 0.86), 3), "fuzzy_similarity")

    return sorted(found.values(), key=lambda e: (-e.confidence, e.skill_name))


def normalise_phrase(phrase: str) -> str | None:
    """Return the canonical skill name for any alias, or None."""
    target = phrase.strip().lower()
    for spec in SKILLS:
        if target in {spec.name.lower(), *[a.lower() for a in spec.aliases], *[w.lower() for w in spec.weak]}:
            return spec.name
    return None


def taxonomy_size() -> int:
    return len(SKILLS)
