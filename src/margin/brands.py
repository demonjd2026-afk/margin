"""Brand name to active ingredient.

A person looking a drug up types the name on the box. ClinicalTrials.gov
indexes the ingredient, so searching it for "Lipitor" finds only the handful
of trials that happen to spell the brand out, and misses the hundreds filed
under atorvastatin. The result is not merely incomplete: it is a confident,
wrong number on a household drug, which is the worst thing this tool could
show.

Two public resolvers, tried in order, neither needing a key:

* the National Library of Medicine's RxNorm, which answers with the pure
  ingredient whatever form the brand comes in;
* openFDA's drug labels, for names RxNorm doesn't hold. A brand can have
  several labels, some for another form or a combination ("Advil" covers one
  with acetaminophen), so the shortest name shared most widely wins.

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
        doc = get_json(f"{_FDA_LABEL}?search={quoted}&limit=20", pace=0.2)
    except Exception as exc:                      # a miss is a 404, not a fault
        log.debug("openFDA brand lookup failed for %r: %s", name, exc)
        return None

    seen: dict[str, int] = {}
    for label in (doc or {}).get("results") or []:
        fda = label.get("openfda") or {}
        if name.lower() in [b.lower() for b in fda.get("brand_name") or []]:
            for generic in (fda.get("generic_name") or [])[:1]:
                seen[generic.lower()] = seen.get(generic.lower(), 0) + 1
    return min(seen, key=lambda g: (-seen[g], len(g))) if seen else None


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

    found = [concept["name"]
             for group in ((related or {}).get("relatedGroup") or {}).get("conceptGroup") or []
             for concept in group.get("conceptProperties") or [] if concept.get("name")]
    return " and ".join(sorted(found)) or None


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
    for resolver in (_via_rxnorm, _via_openfda):
        found = resolver(name)
        if not found:
            continue
        candidate = normalise(found)
        if set(key.split()) <= set(candidate.split()):
            break                                 # "insulin" stays "insulin", not one kind of it
        if candidate:
            resolved = candidate
            log.info("resolved brand %r -> %r", name, resolved)
            break

    _memo[key] = resolved
    return resolved
