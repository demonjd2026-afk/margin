#!/usr/bin/env python3
"""Download every interventional trial for the cohort, with enrolled ages.

The first build read one page of at most 200 trials per drug and said nothing
about the rest. This walks every page, and also keeps the posted baseline
tables, which record the ages of the people who actually took part.

Usage:
    python scripts/fetch_trials.py --out data/trials.jsonl.gz
"""
from __future__ import annotations

import argparse
import gzip
import json
import logging
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from margin.sources import cms, ctgov      # noqa: E402

log = logging.getLogger("margin.fetch")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--cohort", type=int, default=350)
    ap.add_argument("--out", type=Path, default=Path("data/trials.jsonl.gz"))
    args = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(message)s")

    singles = [t for t in cms.treated_populations() if not t.combination and t.key]
    keys = list(dict.fromkeys(t.key for t in singles[:args.cohort]))
    started = time.time()

    def one(key: str) -> tuple[str, list[dict]]:
        return key, [{**t.to_dict(), "adult": t.is_adult_trial, "patients": t.is_patient_trial}
                     for t in ctgov.trials_for(key, limit=None, use_cache=False)
                     if t.studies(key)]

    trials: dict[str, dict] = {}
    with ThreadPoolExecutor(3) as pool:
        for i, (key, found) in enumerate(pool.map(one, keys), 1):
            for t in found:
                trials.setdefault(t["nct_id"], {**t, "drugs": []})["drugs"].append(key)
            if i % 25 == 0:
                log.info("%d/%d drugs, %d trials, %.0fs", i, len(keys), len(trials),
                         time.time() - started)

    args.out.parent.mkdir(parents=True, exist_ok=True)
    with gzip.open(args.out, "wt") as fh:
        for t in trials.values():
            fh.write(json.dumps(t) + "\n")
    log.info("wrote %d unique trials for %d drugs", len(trials), len(keys))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
