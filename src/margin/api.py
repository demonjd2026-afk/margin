"""Margin's HTTP service.

Two paths to an answer, which is what makes this a product rather than a
report:

* a drug in the warm snapshot answers immediately, from the dataset built by
  ``scripts/build_dataset.py``;
* any other drug is assembled live from Medicare Part D, ClinicalTrials.gov
  and openFDA on request, then cached.

The live path is the same code as the batch path, so an answer never depends
on which route produced it.
"""
from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import brands
from .naming import normalise
from .sources import cms, ctgov, openfda

log = logging.getLogger("margin.api")

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "web"
SNAPSHOT = ROOT / "docs" / "data" / "margin.json"

@asynccontextmanager
async def lifespan(_: FastAPI):
    """Load the warm snapshot once, before the first request."""
    global _snapshot, _by_key
    if SNAPSHOT.exists():
        _snapshot = json.loads(SNAPSHOT.read_text())
        _by_key = {row["k"]: row for row in _snapshot}
        log.info("snapshot loaded: %d drugs", len(_snapshot))
    yield


app = FastAPI(
    lifespan=lifespan,
    title="Margin",
    version="0.1.0",
    description="Who takes a drug, and who was it tested on?",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)
app.add_middleware(
    CORSMiddleware, allow_origins=["*"], allow_methods=["GET"], allow_headers=["*"]
)


@app.middleware("http")
async def no_store_static(request, call_next):
    """Keep the browser from serving a stale interface.

    The API's own answers are safe to cache, but a cached stylesheet or
    script paired with a fresh document produces a half-rendered page that
    looks like a bug in the app rather than in the cache.
    """
    response = await call_next(request)
    if not request.url.path.startswith("/api"):
        response.headers["Cache-Control"] = "no-store, must-revalidate"
    return response

_snapshot: list[dict] = []
_by_key: dict[str, dict] = {}
_live_cache: dict[str, dict] = {}
_treated_index: dict[str, Any] = {}


def _treated_lookup(key: str):
    """Part D volume for one ingredient, from a lazily built national index."""
    if not _treated_index:
        for pop in cms.treated_populations(min_claims=0):
            _treated_index.setdefault(pop.key, pop)
    return _treated_index.get(key)


def _assemble_live(key: str) -> dict:
    """Compute one drug's answer from the three sources, right now."""
    treated = _treated_lookup(key)
    trials = ctgov.trials_for(key, limit=200)
    studying = [t for t in trials if t.studies(key)]
    adult = [t for t in studying if t.is_adult_trial]
    if not adult:
        raise HTTPException(404, f"no adult trials found that study '{key}'")

    admits = [t for t in adult if t.admits(75)]
    capped = [t for t in adult if t.caps_age]
    tested = 100.0 * len(admits) / len(adult)
    harm = openfda.harm_profile(key)

    treated_pct = treated.pct_65plus if treated else None
    return {
        "n": treated.generic if treated else key.title(),
        "k": key,
        "tr": round(treated_pct, 1) if treated_pct is not None else None,
        "te": round(tested, 1),
        "g": round(treated_pct - tested, 1) if treated_pct is not None else None,
        "t": len(adult),
        "cap": (sorted(t.max_age_years for t in capped)[len(capped) // 2] if capped else None),
        "c": int(treated.claims) if treated else None,
        "f": harm.total,
        "h65": round(harm.share_at_least(65), 1) if harm.total else None,
        "live": True,
    }


@app.get("/api/health")
def health() -> dict:
    return {"ok": True, "snapshot": len(_snapshot), "live_cached": len(_live_cache)}


@app.get("/api/drugs")
def drugs(limit: int = 400) -> JSONResponse:
    """The ranked snapshot, widest evidence gap first."""
    return JSONResponse(_snapshot[:limit])


@app.get("/api/drug/{name}")
def drug(name: str) -> dict:
    """One drug: snapshot if known, otherwise assembled live from source.

    A name that isn't an ingredient is sent through the brand resolver first.
    Searching the trial registry for a brand matches only the trials that
    spell it out, which yields a confident wrong number rather than a miss —
    so resolution happens before any answer is assembled, not after one looks
    thin. ``via`` records the name the user typed when it was redirected.
    """
    key = normalise(name)
    if not key:
        raise HTTPException(400, "empty drug name")

    if key in _by_key:
        return {**_by_key[key], "live": False}
    if key in _live_cache:
        return _live_cache[key]

    via = None
    ingredient = brands.to_ingredient(name)
    if ingredient:
        via = name.strip().title()
        key = ingredient
        if key in _by_key:
            return {**_by_key[key], "live": False, "via": via}
        if key in _live_cache:
            return {**_live_cache[key], "via": via}

    record = _assemble_live(key)
    _live_cache[key] = record
    return {**record, "via": via} if via else record


if WEB.exists():
    @app.get("/")
    def index() -> FileResponse:
        return FileResponse(WEB / "index.html")

    app.mount("/", StaticFiles(directory=WEB), name="web")
