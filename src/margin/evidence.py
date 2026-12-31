"""The representation gap: people who take a drug against people in its trials.

Both sides are shares of *people* and both use the same line, 65 years:

    users 65+          MEPS, US adults of every age and payer, 2021-2023
    participants 65+   ClinicalTrials.gov posted baseline tables

    gap = users 65+  -  participants 65+      (percentage points)

Each side carries a 95% interval. A drug is called "under-represented" only
when the two intervals do not touch, which is stricter than a 5% test.
"""
from __future__ import annotations

import random
from collections.abc import Iterable

MIN_TRIALS = 5
MIN_PARTICIPANTS = 200


def pooled_share(pairs: list[tuple[int, int]], *, draws: int = 2000,
                 seed: int = 0) -> tuple[float, float, float]:
    """Pooled 65+ share over trials, with a bootstrap interval over trials.

    Whole trials are resampled, not participants: people inside one trial were
    admitted by the same rules, so treating them as independent would make the
    interval far too narrow.

    >>> pooled_share([(10, 100), (10, 100)])
    (10.0, 10.0, 10.0)
    """
    rng = random.Random(seed)
    share = 100 * sum(a for a, _ in pairs) / sum(n for _, n in pairs)
    boot = []
    for _ in range(draws):
        pick = rng.choices(pairs, k=len(pairs))
        boot.append(100 * sum(a for a, _ in pick) / sum(n for _, n in pick))
    boot.sort()
    return share, boot[int(0.025 * draws)], boot[int(0.975 * draws) - 1]


def enrolled(trials: Iterable[dict]) -> dict | None:
    """Enrolled 65+ share for one drug, or None when too little is posted."""
    pairs = [(t["enrolled_65plus"], t["enrolled_known"]) for t in trials
             if t.get("enrolled_known")]
    people = sum(n for _, n in pairs)
    if len(pairs) < MIN_TRIALS or people < MIN_PARTICIPANTS:
        return None
    share, lo, hi = pooled_share(pairs)
    return {"share65": share, "lo": lo, "hi": hi, "trials": len(pairs), "people": people}


def comparable_route(local_pct: float) -> bool:
    """Is the drug mostly swallowed or injected, not a drop, cream or inhaler?

    Cyclosporine is mostly eye drops in the community and mostly a transplant
    medicine in trials. Comparing those would be comparing two treatments.
    """
    return local_pct <= 20


def verdict(users: dict, trial: dict) -> str:
    """under / over / unclear, judged on whether the intervals touch."""
    if users["lo"] > trial["hi"]:
        return "under"
    if users["hi"] < trial["lo"]:
        return "over"
    return "unclear"
