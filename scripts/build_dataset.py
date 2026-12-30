#!/usr/bin/env python3
"""Build the Margin dataset: tested, treated and harmed, per drug.

Cohort selection is deliberately mechanical - the top N generic ingredients by
Medicare Part D claim volume - so that no drug is cherry-picked to make the
finding look stronger.

Usage:
    python scripts/build_dataset.py --cohort 350 --out data/margin.json
"""
from __future__ import annotations

import argparse
import json
import logging
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from margin.sources import cms, ctgov, openfda      # noqa: E402

log = logging.getLogger("margin.build")


def build(cohort: int, trials_per_drug: int) -> list[dict]:
    treated = cms.treated_populations()
    log.info("CMS: %d generic ingredients above the volume floor", len(treated))

    # Single ingredients only: a combination product cannot be matched to a
    # single-agent trial population without attributing effects between agents.
    singles = [t for t in treated if not t.combination][:cohort]
    log.info("cohort: %d single-ingredient drugs", len(singles))

    records = []
    for i, drug in enumerate(singles, 1):
        try:
            trials = ctgov.trials_for(drug.key, limit=trials_per_drug)
            harm = openfda.harm_profile(drug.key)
        except Exception as exc:                      # noqa: BLE001
            log.warning("%-28s skipped: %s", drug.key, exc)
            continue

        # Only trials that actually study the drug, in an adult population,
        # count as adult evidence. See Trial.studies / Trial.is_adult_trial.
        studying = [t for t in trials if t.studies(drug.key)]
        adult = [t for t in studying if t.is_adult_trial]
        admits_75 = [t for t in adult if t.admits(75)]
        admits_85 = [t for t in adult if t.admits(85)]
        capped = [t for t in adult if t.caps_age]
        tested_75 = 100.0 * len(admits_75) / len(adult) if adult else None

        records.append({
            "generic": drug.generic,
            "key": drug.key,
            # treated
            "claims": drug.claims,
            "claims_65plus": drug.claims_65plus,
            "treated_pct_65plus": drug.pct_65plus,
            # tested
            "n_trials_matched": len(trials),
            "n_trials_studying": len(studying),
            "n_adult_trials": len(adult),
            "pct_adult_admitting_75": tested_75,
            "pct_adult_admitting_85": (100.0 * len(admits_85) / len(adult)) if adult else None,
            "pct_adult_age_capped": (100.0 * len(capped) / len(adult)) if adult else None,
            "median_age_cap": (sorted(t.max_age_years for t in capped)[len(capped) // 2]
                               if capped else None),
            # the headline descriptive measure
            "evidence_gap": (drug.pct_65plus - tested_75) if tested_75 is not None else None,
            # harmed
            "faers_reports": harm.total,
            "harm_pct_65plus": harm.share_at_least(65),
            "harm_pct_75plus": harm.share_at_least(75),
            "fatal_pct_18_64": harm.fatal_rate(18, 64),
            "fatal_pct_75plus": harm.fatal_rate(75, 110),
        })
        if i % 25 == 0:
            log.info("  %d/%d  (%s)", i, len(singles), drug.key)

    return records


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--cohort", type=int, default=350,
                    help="number of ingredients, by Part D claim volume")
    ap.add_argument("--trials-per-drug", type=int, default=200)
    ap.add_argument("--out", type=Path, default=Path("data/margin.json"))
    args = ap.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(message)s")
    records = build(args.cohort, args.trials_per_drug)

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(records, indent=1))
    log.info("wrote %d records -> %s", len(records), args.out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
