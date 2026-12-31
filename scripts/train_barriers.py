#!/usr/bin/env python3
"""Fit the barrier classifier and score it once on the held-out criteria.

Encoder, features and regularisation were chosen by cross-validation on
data/labels/train.jsonl only. data/labels/test.jsonl is a random draw, one
criterion per trial, from trials that contribute nothing to training.

Usage:  python scripts/train_barriers.py      (needs scikit-learn)
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from sklearn.linear_model import LogisticRegression                       # noqa: E402

from margin.criteria import (HEAD, LEARNED, BarrierModel, Criterion,      # noqa: E402
                             Encoder, features, keyword_labels)


def load(name: str):
    rows = [json.loads(line) for line in (ROOT / "data/labels" / f"{name}.jsonl").open()]
    truth = np.array([[k in r["labels"] for k in LEARNED] for r in rows])
    return [Criterion(r["section"], r["text"]) for r in rows], truth


def prf(pred, truth):
    tp = (pred & truth).sum()
    p, r = tp / max(pred.sum(), 1), tp / max(truth.sum(), 1)
    return float(p), float(r), float(2 * p * r / max(p + r, 1e-9))


def main() -> int:
    crit, truth = load("train")
    x = features(crit, Encoder())
    heads = [LogisticRegression(C=30, class_weight="balanced", max_iter=5000).fit(x, truth[:, j])
             for j in range(len(LEARNED))]
    np.savez(HEAD, weights=np.vstack([h.coef_ for h in heads]).astype(np.float32),
             bias=np.array([h.intercept_[0] for h in heads], dtype=np.float32))

    crit, truth = load("test")
    model = BarrierModel().scores(crit) >= 0.5
    words = np.array([[k in keyword_labels(c) for k in LEARNED] for c in crit])

    rng = np.random.default_rng(0)
    diffs = []
    for _ in range(4000):
        i = rng.integers(0, len(crit), len(crit))
        diffs.append(prf(model[i], truth[i])[2] - prf(words[i], truth[i])[2])
    report = {
        "test_criteria": len(crit), "test_positives": int(truth.sum()),
        "train_criteria": len(load("train")[0]),
        "model": dict(zip(("precision", "recall", "f1"), prf(model, truth))),
        "keywords": dict(zip(("precision", "recall", "f1"), prf(words, truth))),
        "f1_gain_95ci": [float(np.percentile(diffs, 2.5)), float(np.percentile(diffs, 97.5))],
        "per_barrier": {k: {"n": int(truth[:, j].sum()),
                            "model": prf(model[:, j], truth[:, j]),
                            "keywords": prf(words[:, j], truth[:, j])}
                        for j, k in enumerate(LEARNED)},
    }
    (ROOT / "docs").mkdir(exist_ok=True)
    (ROOT / "docs/model-eval.json").write_text(json.dumps(report, indent=1))
    print(json.dumps(report, indent=1))
    for c, m, t in zip(crit, model, truth):
        if (m != t).any():
            print([LEARNED[i] for i in np.where(m & ~t)[0]], "missed",
                  [LEARNED[i] for i in np.where(t & ~m)[0]], "|", c.section[0], c.text[:110])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
