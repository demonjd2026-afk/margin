"""CMS Medicare Part D - used only to choose which drugs to study.

The cohort is the most-dispensed single ingredients in Part D, so no drug is
hand-picked. Part D is *not* used to say who takes a drug: it is Medicare, so
its users are mostly 65 or over by definition. See ``margin.sources.meps``.
"""
from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass

from ..http import get_json
from ..naming import is_combination, normalise

DATASET = "3463648b-1971-478d-84ca-80cadc758153"   # release year 2023
URL = f"https://data.cms.gov/data-api/v1/dataset/{DATASET}/data"
PAGE = 5000


@dataclass(frozen=True)
class TreatedPopulation:
    """National Part D volume for one generic ingredient."""

    generic: str          # name as CMS reports it
    key: str              # normalised ingredient key
    claims: float
    claims_65plus: float
    beneficiaries: float
    combination: bool
    suppressed_rows: int  # rows where CMS withheld the 65+ count as too small

    @property
    def pct_65plus(self) -> float:
        return 100.0 * self.claims_65plus / self.claims if self.claims else float("nan")


def _num(value) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return 0.0


def fetch_national() -> list[dict]:
    """Page through every national-level row of the dataset."""
    rows: list[dict] = []
    offset = 0
    while True:
        batch = get_json(URL, {"size": PAGE, "offset": offset,
                               "filter[Prscrbr_Geo_Desc]": "National"})
        if not batch:
            break
        rows.extend(batch)
        offset += len(batch)
        if len(batch) < PAGE:
            break
    return rows


def treated_populations(min_claims: float = 100_000) -> list[TreatedPopulation]:
    """Aggregate brand rows up to generic ingredients above a volume floor.

    The floor keeps the cohort to drugs with enough volume that the trial
    comparison is meaningful, and avoids CMS small-cell suppression dominating.
    """
    agg: dict[str, dict] = defaultdict(
        lambda: {"claims": 0.0, "ge65": 0.0, "benes": 0.0, "suppressed": 0, "label": ""}
    )
    for row in fetch_national():
        generic = (row.get("Gnrc_Name") or "").strip()
        if not generic:
            continue
        bucket = agg[generic]
        bucket["label"] = generic
        bucket["claims"] += _num(row.get("Tot_Clms"))
        bucket["ge65"] += _num(row.get("GE65_Tot_Clms"))
        bucket["benes"] += _num(row.get("Tot_Benes"))
        if (row.get("GE65_Sprsn_Flag") or "").strip():
            bucket["suppressed"] += 1

    out = [
        TreatedPopulation(
            generic=b["label"],
            key=normalise(b["label"]),
            claims=b["claims"],
            claims_65plus=b["ge65"],
            beneficiaries=b["benes"],
            combination=is_combination(b["label"]),
            suppressed_rows=b["suppressed"],
        )
        for b in agg.values()
        if b["claims"] >= min_claims
    ]
    out.sort(key=lambda t: -t.claims)
    return out
