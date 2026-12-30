"""openFDA FAERS - who is actually *harmed*.

FAERS collects spontaneous adverse-event reports. It is emphatically not a
census of treated patients: reporting is voluntary, biased toward serious
events, and carries no denominator. Margin uses it for one narrow purpose -
the age distribution of reported harm - and always alongside the CMS
denominator, never on its own.

Each drug costs two requests: one age histogram over all reports, one over
reports with a fatal outcome. openFDA allows 1,000 requests per day per IP
without a key, so a cohort of roughly 400 drugs fits in a single day's budget.
"""
from __future__ import annotations

from dataclasses import dataclass

from urllib.parse import quote

from ..http import get_json

URL = "https://api.fda.gov/drug/event.json"
MAX_AGE = 110   # guards against obviously bad ages in reporter-entered data


@dataclass
class HarmProfile:
    """Age distribution of adverse-event reports for one ingredient."""

    ingredient: str
    ages: dict[int, int]          # age in years -> report count
    fatal_ages: dict[int, int]    # same, restricted to reports with a death outcome

    @property
    def total(self) -> int:
        return sum(self.ages.values())

    def share_at_least(self, age: int) -> float:
        """Share of aged reports from patients at or above ``age``."""
        if not self.total:
            return float("nan")
        return 100.0 * sum(n for a, n in self.ages.items() if a >= age) / self.total

    def fatal_rate(self, lo: int, hi: int) -> float:
        """Percentage of reports in an age band that record a death."""
        band = sum(n for a, n in self.ages.items() if lo <= a <= hi)
        if not band:
            return float("nan")
        dead = sum(n for a, n in self.fatal_ages.items() if lo <= a <= hi)
        return 100.0 * dead / band


def _histogram(ingredient: str, fatal: bool) -> dict[int, int]:
    # openFDA's query grammar needs the phrase quoted and the whole expression
    # percent-encoded; multi-word ingredients ("insulin glargine") break otherwise.
    search = quote(f'patient.drug.medicinalproduct:"{ingredient}"', safe=':"')
    if fatal:
        search += "+AND+seriousnessdeath:1"
    payload = get_json(f"{URL}?search={search}&count=patient.patientonsetage", pace=0.3)
    if not payload:
        return {}
    return {
        int(row["term"]): int(row["count"])
        for row in payload.get("results", [])
        if isinstance(row.get("term"), (int, float)) and 0 <= row["term"] <= MAX_AGE
    }


def harm_profile(ingredient: str) -> HarmProfile:
    """Two calls: all aged reports, and the fatal subset."""
    return HarmProfile(
        ingredient=ingredient,
        ages=_histogram(ingredient, fatal=False),
        fatal_ages=_histogram(ingredient, fatal=True),
    )
