"""Drug-name normalisation across three systems that name drugs differently.

CMS reports dispensing names carrying a salt form ("Metformin Hcl",
"Amlodipine Besylate"). ClinicalTrials.gov uses investigator free text.
openFDA carries whatever the reporter wrote. Comparing the three needs a
common key.

This module does the deterministic part: stripping salt forms, dosage words
and punctuation. It is intentionally conservative - it never guesses between
two different ingredients. Residual cases are handled by the embedding-based
matcher in ``margin.matching``, which is only consulted when the deterministic
key fails to resolve.
"""
from __future__ import annotations

import re

# Salt and ester forms appended to an ingredient name in dispensing data.
SALTS = {
    "hcl", "hydrochloride", "sodium", "potassium", "calcium", "magnesium",
    "besylate", "succinate", "tartrate", "maleate", "mesylate", "sulfate",
    "sulphate", "fumarate", "citrate", "acetate", "phosphate", "bitartrate",
    "napsylate", "nitrate", "bromide", "chloride", "carbonate", "gluconate",
    "oxalate", "furoate", "propionate", "valerate", "dipropionate", "xinafoate",
    "tromethamine", "arginine", "lysine", "meglumine", "disoproxil", "etexilate",
    "hyclate", "monohydrate", "dihydrate", "anhydrous", "micronized", "base",
}

# Formulation words that are not part of the ingredient.
FORMS = {
    "er", "xr", "sr", "cr", "dr", "la", "xl", "odt", "hfa", "ec",
    "tablet", "tablets", "capsule", "capsules", "injection", "solution",
    "suspension", "cream", "ointment", "patch", "inhaler", "drops", "gel",
}

_PUNCT = re.compile(r"[^a-z0-9\s/-]")
_SPACE = re.compile(r"\s+")


def normalise(name: str) -> str:
    """Return a comparable ingredient key for a drug name.

    >>> normalise("Metformin Hcl")
    'metformin'
    >>> normalise("Amlodipine Besylate")
    'amlodipine'
    >>> normalise("Insulin Glargine")
    'insulin glargine'
    """
    if not name:
        return ""
    text = _PUNCT.sub(" ", name.lower())
    words = [w for w in _SPACE.split(text) if w]
    kept = [w for w in words if w not in SALTS and w not in FORMS and not w.isdigit()]
    # A combination product keeps both ingredients; never collapse to one.
    return " ".join(kept).strip()


def is_combination(name: str) -> bool:
    """True when a dispensing name covers more than one active ingredient."""
    return bool(re.search(r"[-/]|\band\b", (name or "").lower()))
