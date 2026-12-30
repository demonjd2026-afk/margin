"""ClinicalTrials.gov - who was *tested*.

Margin reads interventional studies of a given ingredient and records the
eligibility window each one declared: the explicit age bounds, and the raw
free-text criteria block that the NLP layer later turns into structured rules.

Only the age bounds are parsed here. Everything subtler - renal thresholds,
polypharmacy limits, comorbidity exclusions - lives in free text and is
handled in ``margin.criteria``.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

from ..http import get_json

URL = "https://clinicaltrials.gov/api/v2/studies"
FIELDS = ("NCTId,BriefTitle,OverallStatus,StudyType,Phase,EnrollmentCount,"
          "MinimumAge,MaximumAge,EligibilityCriteria,InterventionName")
_AGE = re.compile(r"^\s*(\d+)\s*Year", re.I)


@dataclass
class Trial:
    nct_id: str
    title: str
    status: str
    phase: str
    enrollment: int | None
    min_age_years: int | None
    max_age_years: int | None
    interventions: tuple[str, ...] = ()
    criteria_text: str = field(repr=False, default="")

    @property
    def caps_age(self) -> bool:
        """True when the protocol declared an upper age limit at all."""
        return self.max_age_years is not None

    def admits(self, age: int) -> bool:
        """Would this protocol's declared age window enrol someone of ``age``?"""
        if self.min_age_years is not None and age < self.min_age_years:
            return False
        if self.max_age_years is not None and age > self.max_age_years:
            return False
        return True

    @property
    def is_adult_trial(self) -> bool:
        """Does this protocol's window cover the adult therapeutic population?

        A purely paediatric study is not weak adult evidence - it is evidence
        about a different population, and counting it as an "age-capped adult
        trial" is a category error. Margin excludes such studies from the
        denominator rather than treating them as restrictive adult trials.
        """
        return self.admits(40)

    def studies(self, ingredient: str) -> bool:
        """Is the ingredient actually among this trial's interventions?

        ClinicalTrials.gov free-text search matches studies that merely mention
        a drug (as background therapy, a comparator in prose, or an exclusion).
        Requiring it to appear in an intervention name removes those.
        """
        parts = (ingredient or "").lower().split()
        if not parts:
            return False
        token = parts[0]
        return any(token in name.lower() for name in self.interventions)


def _years(value: str | None) -> int | None:
    """Parse ClinicalTrials.gov age strings; only year-denominated bounds count."""
    if not value:
        return None
    match = _AGE.match(value)
    return int(match.group(1)) if match else None


def trials_for(ingredient: str, *, limit: int = 200) -> list[Trial]:
    """Interventional studies naming this ingredient as an intervention."""
    payload = get_json(URL, {
        "query.intr": ingredient,
        "filter.advanced": "AREA[StudyType]INTERVENTIONAL",
        "pageSize": min(limit, 1000),
        "fields": FIELDS,
    }, pace=0.1)
    if not payload:
        return []

    out: list[Trial] = []
    for study in payload.get("studies", []):
        section = study.get("protocolSection", {})
        ident = section.get("identificationModule", {})
        status = section.get("statusModule", {})
        design = section.get("designModule", {})
        elig = section.get("eligibilityModule", {})
        out.append(Trial(
            nct_id=ident.get("nctId", ""),
            title=ident.get("briefTitle", ""),
            status=status.get("overallStatus", ""),
            phase=",".join(design.get("phases", []) or []),
            enrollment=(design.get("enrollmentInfo") or {}).get("count"),
            min_age_years=_years(elig.get("minimumAge")),
            max_age_years=_years(elig.get("maximumAge")),
            interventions=tuple(
                i.get("name", "")
                for i in (section.get("armsInterventionsModule", {}) or {}).get("interventions", []) or []
            ),
            criteria_text=elig.get("eligibilityCriteria") or "",
        ))
    return out
