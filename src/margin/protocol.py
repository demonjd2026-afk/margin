"""Check a protocol: which lines would turn older adults away, and why.

This is the part of Margin someone acts on. A trial designer pastes draft
criteria, or names a registered trial, and gets back the specific lines to
reconsider. It flags; it never says a criterion is wrong. Many are there to
keep people safe, and only the study team can judge that.
"""
from __future__ import annotations

import re
from collections.abc import Callable, Iterable

from .criteria import BARRIERS, LEARNED, BarrierModel, Criterion, split_criteria, upper_age

THRESHOLD = 0.5
OLDER = 75

ASK = {
    "age": "Is there a safety reason for this exact age, or could health status decide instead?",
    "kidney": "Kidney function falls with normal ageing. Does the drug's clearance justify this cut-off?",
    "cognition": "Could a capacity assessment or a care partner's support replace a blanket exclusion?",
    "heart": "Would stable, treated disease be acceptable rather than any history?",
    "cancer": "Could cancers that are treated, or unlikely to affect the outcome, be allowed?",
    "medicines": "Most older patients take several medicines. Can this name only real interactions?",
    "function": "Is this about safety, or about ease of attending visits that could be adapted?",
    "open_ended": "Open wording lets each site exclude older people differently. Can it be specific?",
}


# "On maintenance hemodialysis" as an entry requirement says who the trial is
# for; it shuts nobody out for being old. Such a line counts as a kidney or
# heart barrier only if it also sets a limit: a test result, or a "no".
_SETS_A_LIMIT = re.compile(
    r"\b(?:no|non|not|none|never|without|free of|absence|exclu\w+|normal|adequate|acceptable|satisfactory"
    r"|sufficient|preserved|good|function\w*|creatinine|clearance|e?gfr|glomerular|ejection|shortening"
    r"|l?v?ef|qtc?f?|protein\w*)\b|[<\u2264]", re.I)


def _raises(name: str, c: Criterion) -> bool:
    if c.section != "inclusion" or name not in ("kidney", "heart"):
        return True
    return bool(_SETS_A_LIMIT.search(c.text))


def _flag(name: str, score: float | None, detail: str | None = None) -> dict:
    return {"type": name, "label": BARRIERS[name], "ask": ASK[name],
            "score": None if score is None else round(float(score), 2), "detail": detail}


def _age_flag(limit: int) -> dict | None:
    if limit >= OLDER + 10:
        return None
    return _flag("age", None, f"Upper age limit of {limit}")


def check(model: BarrierModel, text: str, max_age: int | None = None) -> dict:
    """Every criterion, in order, with the barriers it raises."""
    criteria = split_criteria(text)
    scores = model.scores(criteria)
    lines, found = [], []
    for c, row in zip(criteria, scores):
        flags = [_flag(k, s) for k, s in zip(LEARNED, row) if s >= THRESHOLD and _raises(k, c)]
        limit = upper_age(c)
        age = _age_flag(limit) if limit else None
        if age:
            flags.insert(0, age)
        found += [f["type"] for f in flags]
        lines.append({"section": c.section, "text": c.text, "flags": flags})
    registry = _age_flag(max_age) if max_age else None
    if registry:
        found.append("age")
    return {
        "lines": lines,
        "max_age": max_age,
        "registry_age_flag": registry,
        "flagged": sum(bool(x["flags"]) for x in lines),
        "barriers": [b for b in BARRIERS if b in found],
    }


def read_many(model: BarrierModel, trials: Iterable[dict],
              progress: Callable[[str], None] | None = None) -> dict[str, dict]:
    """Barrier types present in each trial; the batch form of ``check``."""
    owners, criteria, out = [], [], {}
    for t in trials:
        out[t["nct_id"]] = {"barriers": set(), "order": list(BARRIERS)}
        if t["max_age_years"] and _age_flag(t["max_age_years"]):
            out[t["nct_id"]]["barriers"].add("age")
        for c in split_criteria(t["criteria_text"]):
            owners.append(t["nct_id"])
            criteria.append(c)
    unique = list(dict.fromkeys(criteria))
    found: dict[Criterion, set[str]] = {}
    step = 8192
    for start in range(0, len(unique), step):
        part = unique[start:start + step]
        for c, row in zip(part, model.scores(part)):
            hits = {k for k, s in zip(LEARNED, row) if s >= THRESHOLD and _raises(k, c)}
            limit = upper_age(c)
            if limit and _age_flag(limit):
                hits.add("age")
            found[c] = hits
        if progress:
            progress(f"  read {min(start + step, len(unique))}/{len(unique)} criteria")
    for owner, c in zip(owners, criteria):
        out[owner]["barriers"] |= found[c]
    for r in out.values():
        r["barriers"] = [b for b in BARRIERS if b in r["barriers"]]
    return out
