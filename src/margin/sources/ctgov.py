"""ClinicalTrials.gov - who was *tested*.

Three things are read from each interventional study of an ingredient:

* the declared age window;
* the free-text eligibility criteria, which ``margin.criteria`` classifies;
* where results are posted, how many participants were actually 65 or over.
"""
from __future__ import annotations

import re
from dataclasses import asdict, dataclass, field

from ..http import get_json

URL = "https://clinicaltrials.gov/api/v2/studies"
FIELDS = ("NCTId,BriefTitle,OverallStatus,StudyType,Phase,EnrollmentCount,"
          "MinimumAge,MaximumAge,EligibilityCriteria,HealthyVolunteers,InterventionName,"
          "resultsSection.baselineCharacteristicsModule")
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
    healthy_volunteers: bool = False
    enrolled_65plus: int | None = None   # participants aged 65+, where posted
    enrolled_known: int | None = None    # participants with a posted age group

    def to_dict(self) -> dict:
        return asdict(self)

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

    @property
    def is_patient_trial(self) -> bool:
        """Did it study people with the condition, rather than healthy adults?

        Phase 1 and healthy-volunteer studies recruit the young by design.
        Counting them would exaggerate how far trials sit from real patients.
        """
        early_only = self.phase in ("PHASE1", "EARLY_PHASE1")
        return not self.healthy_volunteers and not early_only

    def studies(self, ingredient: str) -> bool:
        """Is the ingredient actually among this trial's interventions?

        ClinicalTrials.gov free-text search matches studies that merely mention
        a drug (as background therapy, a comparator in prose, or an exclusion).
        Requiring it to appear in an intervention name removes those. For a
        combination ("sacubitril and valsartan") every part has to appear.
        """
        return all(any(names_ingredient(name, part) for name in self.interventions)
                   for part in ingredient.split(" and "))


# Words that, placed directly before an ingredient, name a different drug.
_OTHER_DRUG_PREFIX = {"estradiol": ("ethinyl", "ethinylestradiol", "ethynyl")}


def names_ingredient(text: str, ingredient: str) -> bool:
    """Does ``text`` name this ingredient, as a whole phrase?

    >>> names_ingredient("Insulin aspart", "insulin glargine")
    False
    >>> names_ingredient("Insulin Glargine 100 U/mL", "insulin glargine")
    True
    >>> names_ingredient("Ethinyl estradiol/levonorgestrel", "estradiol")
    False
    """
    phrase = (ingredient or "").lower().strip()
    if not phrase:
        return False
    blocked = _OTHER_DRUG_PREFIX.get(phrase, ())
    for match in re.finditer(rf"(?<![a-z]){re.escape(phrase)}(?![a-z])", text.lower()):
        before = re.findall(r"[a-z]+", text.lower()[:match.start()])
        if not (before and before[-1] in blocked):
            return True
    return False


def _years(value: str | None) -> int | None:
    """Parse ClinicalTrials.gov age strings; only year-denominated bounds count."""
    if not value:
        return None
    match = _AGE.match(value)
    return int(match.group(1)) if match else None


def _count(value: str | None) -> int | None:
    try:
        return int(float((value or "").replace(",", "")))
    except ValueError:
        return None


def enrolled_ages(baseline: dict) -> tuple[int, int] | None:
    """(participants aged 65+, participants counted) from a baseline table.

    Only the registry's standard three-band table is used ("<=18 years",
    "Between 18 and 65 years", ">=65 years"). Custom bands and mean ages are
    ignored rather than converted, because either would need an assumption.
    """
    for measure in baseline.get("measures", []):
        if measure.get("title") != "Age, Categorical":
            continue
        if "participant" not in (measure.get("unitOfMeasure") or "").lower():
            continue
        classes = measure.get("classes") or []
        if len(classes) != 1:
            continue
        bands = {c.get("title"): c.get("measurements") or []
                 for c in classes[0].get("categories") or []}
        if ">=65 years" not in bands or "Between 18 and 65 years" not in bands:
            continue

        groups = baseline.get("groups") or []
        totals = [g["id"] for g in groups if (g.get("title") or "").strip().lower() == "total"]
        wanted = set(totals[:1]) or {g["id"] for g in groups}

        sums = {}
        for title, cells in bands.items():
            values = [_count(c.get("value")) for c in cells if c.get("groupId") in wanted]
            if not values or any(v is None for v in values):
                break
            sums[title] = sum(values)
        else:
            known = sum(sums.values())
            if known:
                return sums[">=65 years"], known
    return None


def _parse(study: dict) -> Trial:
    section = study.get("protocolSection", {})
    ident = section.get("identificationModule", {})
    design = section.get("designModule", {})
    elig = section.get("eligibilityModule", {})
    arms = section.get("armsInterventionsModule", {}) or {}
    ages = enrolled_ages((study.get("resultsSection") or {})
                         .get("baselineCharacteristicsModule") or {})
    return Trial(
        nct_id=ident.get("nctId", ""),
        title=ident.get("briefTitle", ""),
        status=section.get("statusModule", {}).get("overallStatus", ""),
        phase=",".join(design.get("phases", []) or []),
        enrollment=(design.get("enrollmentInfo") or {}).get("count"),
        min_age_years=_years(elig.get("minimumAge")),
        max_age_years=_years(elig.get("maximumAge")),
        interventions=tuple(i.get("name", "") for i in arms.get("interventions", []) or []),
        criteria_text=elig.get("eligibilityCriteria") or "",
        healthy_volunteers=bool(elig.get("healthyVolunteers")),
        enrolled_65plus=ages[0] if ages else None,
        enrolled_known=ages[1] if ages else None,
    )


def trials_for(ingredient: str, *, limit: int | None = 1000,
               use_cache: bool = True) -> list[Trial]:
    """Interventional studies naming this ingredient, walking every page.

    ``limit`` bounds a live request; ``None`` reads the whole registry result.
    """
    out: list[Trial] = []
    token = None
    while True:
        params = {
            "query.intr": ingredient.replace(" and ", " AND "),
            "filter.advanced": "AREA[StudyType]INTERVENTIONAL",
            "pageSize": 500 if limit is None else 100,       # a live server has little memory to spare
            "fields": FIELDS,
        }
        if token:
            params["pageToken"] = token
        payload = get_json(URL, params, pace=0.1, use_cache=use_cache) or {}
        out.extend(_parse(s) for s in payload.get("studies", []))
        token = payload.get("nextPageToken")
        if not token or (limit is not None and len(out) >= limit):
            return out[:limit]


def trial(nct_id: str) -> Trial | None:
    """One registered study by number, or None when the registry has none."""
    payload = get_json(f"{URL}/{nct_id}", {"fields": FIELDS}, tries=2, timeout=20)
    return _parse(payload) if payload else None
