"""Reading eligibility criteria for barriers that fall hardest on older adults.

An upper age limit is easy to see. Most of what keeps older people out of
trials is not: a creatinine cut-off, "no other medicines", "no significant
illness in the investigator's opinion". This module splits a protocol's free
text into single criteria and assigns each one zero or more barrier types.

``keyword_labels`` is the transparent baseline. ``BarrierModel`` is the learned
classifier the service uses; ``docs/model-card.md`` reports both on the same
held-out criteria.
"""
from __future__ import annotations

import re
import urllib.request
from dataclasses import dataclass
from pathlib import Path

import numpy as np

BARRIERS = {
    "age": "Upper age limit",
    "kidney": "Kidney function",
    "cognition": "Memory or cognition",
    "heart": "Heart or stroke history",
    "cancer": "Cancer history",
    "medicines": "Other medicines",
    "function": "Frailty, function or life expectancy",
    "open_ended": "Open-ended illness clause",
}

_HEADER = re.compile(r"^\W*(?:key |main |major |general )?(inclusion|exclusion)\b[^:]{0,40}:?\s*$", re.I)
_INLINE = re.compile(r"\b(inclusion|exclusion) criteria\s*:", re.I)
_BULLET = re.compile(r"^\s*(?:[*\-\u2022\u00b7o]\s+|\(?\d{1,2}[.)]\s*|\(?[a-z][.)]\s+)+", re.I)


@dataclass(frozen=True)
class Criterion:
    section: str        # "inclusion" or "exclusion"
    text: str


def split_criteria(block: str) -> list[Criterion]:
    """One criterion per line, tagged with the section it sits in.

    >>> [c.section for c in split_criteria("Inclusion Criteria:\\n\\n* Adults over 18\\n\\nExclusion Criteria:\\n\\n* Dialysis patients")]
    ['inclusion', 'exclusion']
    """
    text = (block or "").replace("\\>", ">").replace("\\<", "<").replace("\\", "")
    text = _INLINE.sub(lambda m: f"\n{m.group(0)}\n", text)
    section, out = "inclusion", []
    for raw in text.splitlines():
        line = raw.strip()
        header = _HEADER.match(line)
        if header:
            section = header.group(1).lower()
            continue
        line = re.sub(r"\s+", " ", _BULLET.sub("", line)).strip()
        if len(line) >= 8 and re.search(r"[a-z]{3}", line, re.I):
            out.append(Criterion(section, line[:600]))
    return out


_RULES = {
    "age": r"(?:\bage[ds]?\b.{0,40}(?:\bto\b|-|\u2013|<|\u2264|less than|under|below|younger|between)\s*\d{2})|(?:\d{2}\s*(?:to|-|\u2013|and)\s*\d{2}\s*(?:years|yrs))|(?:older than|over|>)\s*(?:6|7|8|9)\d\s*(?:years|yrs)",
    "kidney": r"renal|kidney|creatinine|dialysis|\begfr\b|glomerular|nephro",
    "cognition": r"dementia|cognitive|alzheimer|mini.?mental|\bmmse\b|\bmoca\b|memory",
    "heart": r"heart|cardiac|cardio|myocardial|angina|arrhythm|stroke|coronary|\bqt|atrial fib|cerebrovascular",
    "cancer": r"cancer|malignan|neoplas|carcinoma|tumou?r|lymphoma|leuk",
    "medicines": r"concomitant|concurrent (?:use|treatment|medic|therap)|(?:taking|use of|treatment with|receiving|treated with).{0,80}(?:drug|medication|inhibitor|agent|therapy|blocker|anticoag|warfarin|steroid|antidepress)",
    "function": r"life expectancy|ecog|karnofsky|performance status|frail|ambulat|bedridden|wheelchair|nursing home|activities of daily",
    "open_ended": r"(?:any|other|significant|serious|severe|uncontrolled|unstable).{0,60}(?:medical|systemic|illness|disease|condition|disorder)s?.{0,120}(?:investigator|opinion|judg|interfere|safety|risk|participat)",
}
_RULES = {k: re.compile(v, re.I) for k, v in _RULES.items()}


def keyword_labels(criterion: Criterion) -> set[str]:
    """Barrier types by keyword: the baseline the model has to beat."""
    return {name for name, rule in _RULES.items() if rule.search(criterion.text)}


# --------------------------------------------------------------------------
# Upper age limits are arithmetic, so they are parsed rather than predicted.
# --------------------------------------------------------------------------
_NUM = r"(\d{2,3})"
_UPPER = [re.compile(p, re.I) for p in (
    rf"\bage[ds]?\b[^.;]{{0,45}}?\b\d{{1,2}}\s*(?:years?|yrs?|y)?\s*(?:to|-|\u2013|and|through)\s*{_NUM}",
    rf"\b\d{{1,2}}\s*(?:years?|yrs?)?\s*(?:to|-|\u2013|and|through)\s*{_NUM}\s*(?:years?|yrs?|y/o|yo)\b",
    rf"\bage[ds]?\b[^.;]{{0,30}}?(?:<|<=|\u2264|less than|under|below|younger than|up to|no older than)\s*(?:or equal to\s*)?{_NUM}",
    rf"(?:<|<=|\u2264|younger than|no older than)\s*{_NUM}\s*(?:years?|yrs?)\s*(?:of age|old)",
)]
_OVER = [re.compile(p, re.I) for p in (
    rf"(?:older than|over|above|>|>=|\u2265)\s*(?:the age of\s*)?{_NUM}\s*(?:years?|yrs?)",
    rf"\bage[ds]?\b\s*(?:>|>=|\u2265|over|above|older than|greater than|more than)\s*{_NUM}",
)]


def upper_age(criterion: Criterion) -> int | None:
    """The highest age this criterion lets in, if it sets one.

    >>> upper_age(Criterion("inclusion", "Male or female aged 18 to 65 years"))
    65
    >>> upper_age(Criterion("exclusion", "Patients older than 75 years"))
    75
    >>> upper_age(Criterion("inclusion", "Age over 18 years")) is None
    True
    """
    rules = _OVER if criterion.section == "exclusion" else _UPPER
    found = [int(m.group(1)) for rule in rules for m in rule.finditer(criterion.text)]
    found = [a for a in found if 40 <= a <= 100]
    return min(found) if found else None


# --------------------------------------------------------------------------
# The learned classifier
# --------------------------------------------------------------------------
LEARNED = [k for k in BARRIERS if k != "age"]
ENCODER = {
    "repo": "Xenova/bge-small-en-v1.5",
    "files": {"model.onnx": "onnx/model_quantized.onnx", "tokenizer.json": "tokenizer.json"},
}
MODEL_DIR = Path(__file__).resolve().parents[2] / "models"


def fetch_encoder(folder: Path = MODEL_DIR) -> Path:
    """Download the open encoder once (MIT licence, 34 MB)."""
    folder.mkdir(parents=True, exist_ok=True)
    for name, remote in ENCODER["files"].items():
        target = folder / name
        if not target.exists():
            part = target.with_suffix(".part")
            urllib.request.urlretrieve(
                f"https://huggingface.co/{ENCODER['repo']}/resolve/main/{remote}", part)
            part.replace(target)
    return folder


class Encoder:
    """BGE-small sentence embeddings on CPU, with no deep-learning framework."""

    def __init__(self, folder: Path = MODEL_DIR):
        import onnxruntime as ort
        from tokenizers import Tokenizer
        fetch_encoder(folder)
        options = ort.SessionOptions()
        options.intra_op_num_threads = 1       # a small server has less than one core
        # The runtime's own pool keeps the largest block it ever needed for each
        # input shape. On a small server that adds up, so allocate per run.
        options.enable_cpu_mem_arena = False
        options.enable_mem_pattern = False
        self._session = ort.InferenceSession(str(folder / "model.onnx"), options,
                                             providers=["CPUExecutionProvider"])
        self._tokenizer = Tokenizer.from_file(str(folder / "tokenizer.json"))
        self._tokenizer.enable_truncation(160)
        self._tokenizer.enable_padding()

    def __call__(self, texts: list[str], batch: int = 1) -> np.ndarray:
        # One at a time, on purpose. The compressed model picks its number range
        # from everything in a batch, so a line's result would depend on its
        # neighbours. Alone, a line always reads the same, and nothing is padded.
        order = sorted(range(len(texts)), key=lambda i: len(texts[i]))
        out = np.zeros((len(texts), 384), dtype=np.float32)
        for start in range(0, len(order), batch):
            idx = order[start:start + batch]
            enc = self._tokenizer.encode_batch([texts[i] for i in idx])
            ids = np.array([e.ids for e in enc], dtype=np.int64)
            mask = np.array([e.attention_mask for e in enc], dtype=np.int64)
            hidden = self._session.run(None, {
                "input_ids": ids, "attention_mask": mask,
                "token_type_ids": np.zeros_like(ids)})[0]
            cls = hidden[:, 0]
            out[idx] = cls / np.linalg.norm(cls, axis=1, keepdims=True)
        return out


def features(criteria: list[Criterion], encoder: Encoder) -> np.ndarray:
    """Embedding, section, and the keyword signals, side by side."""
    emb = encoder([f"{c.section} criterion: {c.text}" for c in criteria])
    sec = np.array([[c.section == "exclusion"] for c in criteria], dtype=np.float32)
    hits = [keyword_labels(c) for c in criteria]
    kw = np.array([[k in h for k in LEARNED] for h in hits], dtype=np.float32)
    return np.hstack([emb, sec, 0.7 * kw, 0.7 * kw * sec])


class BarrierModel:
    """One logistic head per barrier over ``features``."""

    def __init__(self, folder: Path = MODEL_DIR):
        head = np.load(HEAD)
        self.weights, self.bias = head["weights"], head["bias"]
        self.encoder = Encoder(folder)

    def scores(self, criteria: list[Criterion]) -> np.ndarray:
        if not criteria:
            return np.zeros((0, len(LEARNED)), dtype=np.float32)
        z = features(criteria, self.encoder) @ self.weights.T + self.bias
        return 1 / (1 + np.exp(-z))


HEAD = Path(__file__).resolve().parent / "barrier_head.npz"
