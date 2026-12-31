"""Margin's HTTP service.

    GET  /api/summary          headline figures and model evaluation
    GET  /api/drugs            every indexed drug
    GET  /api/drug/{name}      one drug, by ingredient or brand; built live if new
    GET  /api/trial/{nct_id}   a registered trial's criteria, checked line by line
    POST /api/protocol         draft criteria, checked line by line

Draft criteria sent to /api/protocol are read in memory and never stored or
logged.
"""
from __future__ import annotations

import base64
import ctypes
import gzip
import hashlib
import json
import logging
import re
import threading
import time
import zlib
from collections import OrderedDict, deque
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.exceptions import HTTPException as RawHTTPException

from . import brands, evidence, protocol
from .criteria import BarrierModel
from .http import FetchError
from .naming import normalise
from .sources import ctgov

log = logging.getLogger("margin.api")

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "web"
MAX_CHARS = 30_000
MAX_BODY = 200_000
LIVE_TRIALS = 300          # trials fetched for a drug nobody prepared
LIVE_READ = 12             # of those, how many have their criteria read
HEAVY_PER_MINUTE = 30      # model runs one address may ask for

_data = json.loads((ROOT / "data/evidence.json").read_text())
_eval = json.loads((ROOT / "docs/model-eval.json").read_text())
_drugs = {d["key"]: d for d in _data["drugs"]}

# Results prepared by scripts/build_ready.py: drugs outside the comparison, and
# the reviews of trials the site links to. Reviews stay packed until opened.
_ready = {"drugs": {}, "trials": {}, "drafts": {}}
if (ROOT / "data/ready.json.gz").exists():
    with gzip.open(ROOT / "data/ready.json.gz", "rt") as f:
        _ready = json.load(f)


def _unpack(kind: str, key: str) -> dict | None:
    packed = _ready[kind].get(key)
    return json.loads(zlib.decompress(base64.b64decode(packed))) if packed else None


def digest(text: str) -> str:
    return hashlib.sha256("\n".join(text.split()).encode()).hexdigest()[:24]


class Recent(OrderedDict):
    """A small least-recently-used store, so live lookups cannot grow memory."""

    def put(self, key: str, value: dict, keep: int = 200) -> dict:
        self[key] = value
        self.move_to_end(key)
        while len(self) > keep:
            self.popitem(last=False)
        return value


_one_at_a_time = threading.Lock()
_live: Recent = Recent()
_trials: Recent = Recent()
_model: BarrierModel | None = None
_lock = threading.Lock()


def model() -> BarrierModel:
    global _model
    with _lock:
        if _model is None:
            _model = BarrierModel()
    return _model


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Load in the background: the drug pages need no model, so serve at once.
    threading.Thread(target=model, daemon=True).start()
    yield


app = FastAPI(title="Margin", version="1.0.0", lifespan=lifespan,
              description="Who takes a drug, who was in its trials, and which criteria could exclude them.",
              docs_url="/api/docs", redoc_url=None, openapi_url="/api/openapi.json")


app.add_middleware(GZipMiddleware, minimum_size=1200)


@app.middleware("http")
async def headers(request: Request, call_next):
    if request.method in ("POST", "PUT", "PATCH"):
        length = request.headers.get("content-length", "")
        if not length.isdigit() or int(length) > MAX_BODY:
            return JSONResponse({"detail": "That is too long. Send up to 30,000 characters."}, 413)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Strict-Transport-Security"] = "max-age=31536000"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Cross-Origin-Opener-Policy"] = "same-origin"
    if not request.url.path.startswith("/api"):
        # Revalidate every time, so a new page never runs with an old script.
        response.headers["Cache-Control"] = "no-cache"
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
            "frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
    return response


def _libc(call: str, *args: int) -> None:
    """Ask Linux's allocator for something; elsewhere, do nothing."""
    try:
        getattr(ctypes.CDLL("libc.so.6"), call)(*args)
    except (OSError, AttributeError):
        pass


# Each request thread would otherwise keep a memory pool of its own (M_ARENA_MAX = -8).
_libc("mallopt", -8, 1)

_asked: OrderedDict[str, deque] = OrderedDict()


def _fair(request: Request) -> None:
    """Stop one address from taking the whole server with model runs."""
    who = request.headers.get("cf-connecting-ip") or (request.client.host if request.client else "?")
    now = time.monotonic()
    with _lock:
        times = _asked.setdefault(who, deque())
        _asked.move_to_end(who)
        while len(_asked) > 2000:
            _asked.popitem(last=False)
        while times and now - times[0] > 60:
            times.popleft()
        if len(times) >= HEAVY_PER_MINUTE:
            raise HTTPException(429, "That's a lot of checks in one minute. Wait a moment and try again.")
        times.append(now)


def _users(key: str) -> dict | None:
    """Survey figures for a drug; the survey writes a combination as "a-b"."""
    parts = sorted(key.split(" and "))
    return _data["users"].get(key) or _data["users"].get("-".join(parts))


def _build(key: str, limit: int | None = LIVE_TRIALS, take: int = LIVE_READ) -> dict:
    """The snapshot's calculation, run for one drug."""
    try:
        found = ctgov.trials_for(key, limit=limit)
    except FetchError as exc:
        raise HTTPException(502, "ClinicalTrials.gov did not respond. Try again shortly.") from exc
    trials = [t.to_dict() for t in found
              if t.studies(key) and t.is_adult_trial and t.is_patient_trial]
    if not trials:
        raise HTTPException(404, "No adult patient trials found for that drug.")

    read = [t for t in trials if t["criteria_text"]][:take]
    readings = protocol.read_many(model(), read)
    order = list(protocol.BARRIERS)
    row = {
        "key": key, "name": key.title().replace(" And ", " and "), "live": True,
        "users": _users(key),
        "trials": len(trials), "capped": limit is not None and len(found) >= limit, "read": len(read),
        "barriers": {b: round(100 * sum(b in r["barriers"] for r in readings.values())
                              / max(len(read), 1)) for b in order},
        "examples": [{"id": t["nct_id"], "title": t["title"], "n": t["enrollment"],
                      "barriers": readings[t["nct_id"]]["barriers"]}
                     for t in sorted(read, key=lambda t: -len(readings[t["nct_id"]]["barriers"]))[:8]],
    }
    posted = evidence.enrolled(trials)
    if posted:
        row["enrolled"] = {k: round(v, 1) if isinstance(v, float) else v for k, v in posted.items()}
        if row["users"]:
            row["gap"] = round(row["users"]["share65"] - posted["share65"], 1)
            row["verdict"] = evidence.verdict(row["users"], posted)
    return row


@app.api_route("/api/health", methods=["GET", "HEAD"])
def health() -> dict:
    return {"ok": True, "drugs": len(_drugs), "model_ready": _model is not None}


@app.get("/api/summary")
def summary() -> dict:
    return {**_data["summary"], "evaluation": _eval}


@app.get("/api/drugs")
def drugs() -> list[dict]:
    keep = ("key", "name", "gap", "verdict", "trials")
    return [{**{k: d.get(k) for k in keep}, "users65": d["users"]["share65"],
             "enrolled65": (d.get("enrolled") or {}).get("share65"),
             "users_ci": [d["users"]["lo"], d["users"]["hi"]],
             "enrolled_ci": [d["enrolled"]["lo"], d["enrolled"]["hi"]] if d.get("enrolled") else None,
             "users": d["users"]["users"]} for d in _drugs.values()] + [
            {"key": k, "name": d["name"], "gap": None, "verdict": None, "trials": d["trials"], "users": 0}
            for k, d in _ready["drugs"].items()]


@app.get("/api/drug/{name:path}")
def drug(name: str, request: Request) -> dict:
    key = normalise(name[:80])
    if len(key) < 3:
        raise HTTPException(400, "Enter a drug name of at least three letters.")
    via = None
    if key not in _drugs and key not in _ready["drugs"] and key not in _live:
        # Resolve brands first: the registry matches a brand name only in the
        # few trials that spell it out, which gives a confident wrong answer.
        ingredient = brands.to_ingredient(name[:80])
        if ingredient:
            key, via = ingredient, name.strip().title()
    row = _drugs.get(key) or _ready["drugs"].get(key) or _live.get(key)
    if not row:
        _fair(request)
        # Each lookup is heavy, and two at once might not fit in memory.
        if not _one_at_a_time.acquire(timeout=45):
            raise HTTPException(503, "Margin is busy with another live lookup. Try again in a minute.")
        try:
            row = _live.get(key) or _live.put(key, _build(key))
        finally:
            _libc("malloc_trim", 0)                # give back what the lookup used
            _one_at_a_time.release()
    return {**row, "via": via}


@app.get("/api/trial/{nct_id}")
def trial(nct_id: str, request: Request) -> dict:
    nct_id = nct_id.strip().upper()
    if not re.fullmatch(r"NCT\d{8}", nct_id):
        raise HTTPException(400, "A trial number looks like NCT01234567.")
    if nct_id in _trials:
        return _trials[nct_id]
    prepared = _unpack("trials", nct_id)
    if prepared:
        return prepared
    _fair(request)
    return _trials.put(nct_id, review(nct_id))


def review(nct_id: str) -> dict:
    """Read one registered trial's criteria."""
    try:
        found = ctgov.trial(nct_id)
    except FetchError as exc:
        raise HTTPException(502, "ClinicalTrials.gov did not respond. Try again shortly.") from exc
    if not found:
        raise HTTPException(404, f"ClinicalTrials.gov has no trial {nct_id}.")
    result = protocol.check(model(), found.criteria_text[:MAX_CHARS], found.max_age_years)
    known = found.enrolled_known
    return {
        **result, "id": nct_id, "title": found.title, "status": found.status,
        "interventions": list(found.interventions)[:6], "n": found.enrollment,
        "enrolled65": round(100 * found.enrolled_65plus / known, 1) if known else None,
        "enrolled_known": known}


class Draft(BaseModel):
    text: str = Field(min_length=20, max_length=MAX_CHARS)


@app.post("/api/protocol")
def check_protocol(draft: Draft, request: Request) -> dict:
    prepared = _unpack("drafts", digest(draft.text))        # the site's own example
    if prepared:
        return prepared
    _fair(request)
    result = protocol.check(model(), draft.text)
    if not result["lines"]:
        raise HTTPException(422, "No criteria found. Paste one criterion per line.")
    return result


@app.exception_handler(RequestValidationError)
async def unreadable(_: Request, __: RequestValidationError) -> JSONResponse:
    """Say what to send, without repeating what was sent."""
    return JSONResponse({"detail": "Paste at least 20 characters, and no more than 30,000."}, 422)


@app.exception_handler(RawHTTPException)
async def missing(request: Request, exc: RawHTTPException):
    path = request.url.path
    if exc.status_code == 404 and not path.startswith("/api") and "." not in path.rsplit("/", 1)[-1]:
        if path != "/" and path.endswith("/"):
            return RedirectResponse("/" + path.strip("/"), 308)       # never "//elsewhere"
        return FileResponse(WEB / "index.html", 404)
    return JSONResponse({"detail": exc.detail}, exc.status_code)


@app.api_route("/", methods=["GET", "HEAD"], include_in_schema=False)
@app.api_route("/check", methods=["GET", "HEAD"], include_in_schema=False)
@app.api_route("/method", methods=["GET", "HEAD"], include_in_schema=False)
@app.api_route("/drug/{name}", methods=["GET", "HEAD"], include_in_schema=False)
@app.api_route("/check/{nct_id}", methods=["GET", "HEAD"], include_in_schema=False)
def page() -> FileResponse:
    """Every page is the same document; the client draws the one in the path."""
    return FileResponse(WEB / "index.html")


app.mount("/", StaticFiles(directory=WEB), name="web")
