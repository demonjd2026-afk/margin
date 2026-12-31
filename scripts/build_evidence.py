#!/usr/bin/env python3
"""Build the snapshot the service loads: users, participants, barriers.

Usage:
    python scripts/fetch_trials.py
    python scripts/build_evidence.py      (needs pandas; downloads MEPS files)
"""
from __future__ import annotations

import argparse
import gzip
import json
import logging
import random
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from margin import evidence                                   # noqa: E402
from margin.criteria import BarrierModel                      # noqa: E402
from margin.protocol import read_many                         # noqa: E402
from margin.sources import meps                               # noqa: E402

log = logging.getLogger("margin.evidence")


def rounded(d: dict) -> dict:
    return {k: round(v, 1) if isinstance(v, float) else v for k, v in d.items()}


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--trials", type=Path, default=ROOT / "data/trials.jsonl.gz")
    ap.add_argument("--meps", type=Path, default=ROOT / "data/meps")
    ap.add_argument("--out", type=Path, default=ROOT / "data/evidence.json")
    ap.add_argument("--read-per-drug", type=int, default=60,
                    help="trials whose criteria are read, sampled at random")
    args = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(message)s")

    users = {k: u for k, u in meps.users_by_drug(args.meps).items() if evidence.comparable_route(u["local"])}
    by_drug, every = defaultdict(list), {}
    with gzip.open(args.trials, "rt") as fh:
        for line in fh:
            t = json.loads(line)
            if t["adult"] and t["patients"]:
                every[t["nct_id"]] = t
                for key in t["drugs"]:
                    by_drug[key].append(t)

    cohort = sorted(k for k in by_drug if k in users and len(by_drug[k]) >= 20)
    rng = random.Random(0)
    sample = {}
    for key in cohort:
        with_text = [t for t in by_drug[key] if t["criteria_text"]]
        sample[key] = rng.sample(with_text, min(args.read_per_drug, len(with_text)))
    wanted = {t["nct_id"]: t for ts in sample.values() for t in ts}
    log.info("%d drugs; reading criteria of %d trials", len(cohort), len(wanted))
    readings = read_many(BarrierModel(), wanted.values(), progress=log.info)

    drugs = []
    for key in cohort:
        trials = by_drug[key]
        posted = evidence.enrolled(trials)
        read = [readings[t["nct_id"]] for t in sample[key]]
        prevalence = {b: round(100 * sum(b in r["barriers"] for r in read) / len(read))
                      for b in read[0]["order"]}
        examples = sorted(sample[key], key=lambda t: (-len(readings[t["nct_id"]]["barriers"]),
                                                      -(t["enrollment"] or 0)))[:8]
        row = {
            "key": key, "name": key.title(), "users": rounded(users[key]),
            "trials": len(trials), "read": len(read), "barriers": prevalence,
            "median_barriers": sorted(len(r["barriers"]) for r in read)[len(read) // 2],
            "examples": [{"id": t["nct_id"], "title": t["title"], "n": t["enrollment"],
                          "barriers": readings[t["nct_id"]]["barriers"]} for t in examples],
        }
        if posted:
            row["enrolled"] = rounded(posted)
            row["gap"] = round(users[key]["share65"] - posted["share65"], 1)
            row["verdict"] = evidence.verdict(users[key], posted)
        drugs.append(row)

    ranked = sorted((d for d in drugs if "gap" in d), key=lambda d: -d["gap"])
    gaps = [d["gap"] for d in ranked]
    mid = lambda xs: round(sorted(xs)[len(xs) // 2], 1)       # noqa: E731
    posted = [t for t in every.values() if t["enrolled_known"]]
    summary = {
        "drugs": len(drugs), "compared": len(ranked), "median_gap": mid(gaps),
        "median_users65": mid([d["users"]["share65"] for d in ranked]),
        "median_enrolled65": mid([d["enrolled"]["share65"] for d in ranked]),
        "under": sum(d["verdict"] == "under" for d in ranked),
        "over": sum(d["verdict"] == "over" for d in ranked),
        "patient_trials": len(every), "trials_with_ages": len(posted),
        "participants_with_ages": sum(t["enrolled_known"] for t in posted),
        "trials_read": len(wanted),
        "barriers": {b: round(100 * sum(b in r["barriers"] for r in readings.values())
                              / len(readings)) for b in next(iter(readings.values()))["order"]},
    }
    everyone = {k: rounded(u) for k, u in users.items()}
    args.out.write_text(json.dumps({"summary": summary, "drugs": drugs, "users": everyone}))
    log.info("%s", json.dumps(summary, indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
