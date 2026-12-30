"""Brand name to active ingredient.

A person looking a drug up types the name on the box. ClinicalTrials.gov
indexes the ingredient, so searching it for "Lipitor" finds only the handful
of trials that happen to spell the brand out, and misses the hundreds filed
under atorvastatin. The result is not merely incomplete: it is a confident,
wrong number on a household drug, which is the worst thing this tool could
show.

Two public resolvers, tried in order, neither needing a key:

* openFDA's drug label endpoint, which carries ``openfda.generic_name``
  alongside ``openfda.brand_name``. Already a Margin source, so no new
  dependency;
* the National Library of Medicine's RxNorm, which covers names openFDA's
  label index misses (Glucophage among them).

A name that resolves to itself, or to nothing, is left exactly as it was —
this layer only ever redirects a brand onto its ingredient.
"""
from __future__ import annotations

import logging
import urllib.parse

from .http import get_json
from .naming import normalise

log = logging.getLogger("margin.brands")

_FDA_LABEL = "https://api.fda.gov/drug/label.json"
_RXNORM = "https://rxnav.nlm.nih.gov/REST"

# Resolution is pure given a name, and the HTTP layer caches on disk, but a
# process-local memo keeps repeat lookups off the network entirely.
_memo: dict[str, str | None] = {}


def _via_openfda(name: str) -> str | None:
    """The generic name openFDA files this brand's label under."""
    quoted = urllib.parse.quote(f'openfda.brand_name:"{name}"', safe=':"')
    try:
        doc = get_json(f"{_FDA_LABEL}?search={quoted}&limit=1", pace=0.2)
    except Exception as exc:                      # a miss is a 404, not a fault
        log.debug("openFDA brand lookup failed for %r: %s", name, exc)
        return None

    results = (doc or {}).get("results") or []
    if not results:
        return None
    names = (results[0].get("openfda") or {}).get("generic_name") or []
    return names[0] if names else None


def _via_rxnorm(name: str) -> str | None:
    """RxNorm's ingredient for this name, for what openFDA's labels miss."""
    try:
        doc = get_json(f"{_RXNORM}/rxcui.json", {"name": name}, pace=0.2)
        ids = ((doc or {}).get("idGroup") or {}).get("rxnormId") or []
        if not ids:
            return None
        related = get_json(f"{_RXNORM}/rxcui/{ids[0]}/related.json", {"tty": "IN"}, pace=0.2)
    except Exception as exc:
        log.debug("RxNorm lookup failed for %r: %s", name, exc)
        return None

    for group in ((related or {}).get("relatedGroup") or {}).get("conceptGroup") or []:
        for concept in group.get("conceptProperties") or []:
            if concept.get("name"):
                return concept["name"]
    return None


def to_ingredient(name: str) -> str | None:
    """The normalised ingredient behind a brand name, or None.

    Returns None when the name is already an ingredient, when nothing
    resolves it, or when a resolver answers with the same name back — so a
    caller can treat None as "use what the user typed".
    """
    key = normalise(name)
    if not key:
        return None
    if key in _memo:
        return _memo[key]

    resolved = None
    for resolver in (_via_openfda, _via_rxnorm):
        found = resolver(name)
        if not found:
            continue
        candidate = normalise(found)
        if candidate and candidate != key:
            resolved = candidate
            log.info("resolved brand %r -> %r", name, resolved)
            break

    _memo[key] = resolved
    return resolved
