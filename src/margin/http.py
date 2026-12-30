"""Shared HTTP helper: retries, polite pacing, and an on-disk cache.

Every external call in Margin goes through here so that a rebuild of the
dataset is reproducible and does not re-hit public APIs unnecessarily.
"""
from __future__ import annotations

import hashlib
import json
import logging
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

log = logging.getLogger(__name__)

CACHE_DIR = Path(__file__).resolve().parents[2] / "data" / "cache"
USER_AGENT = "margin/0.1 (research prototype; contact via GitHub demonjd2026-afk/margin)"


class FetchError(RuntimeError):
    """Raised when a source cannot be reached after retries."""


def _key(url: str) -> Path:
    return CACHE_DIR / f"{hashlib.sha256(url.encode()).hexdigest()[:40]}.json"


def get_json(
    url: str,
    params: dict[str, Any] | None = None,
    *,
    tries: int = 4,
    timeout: int = 60,
    pace: float = 0.0,
    use_cache: bool = True,
) -> Any:
    """GET a JSON document, with retries and a content-addressed disk cache.

    ``pace`` sleeps before the request, to stay inside published rate limits.
    A cached response is returned without any network call, which makes the
    dataset build restartable after an interruption.
    """
    if params:
        url = f"{url}?{urllib.parse.urlencode(params, doseq=True)}"

    cached = _key(url)
    if use_cache and cached.exists():
        return json.loads(cached.read_text())

    last: Exception | None = None
    for attempt in range(tries):
        if pace:
            time.sleep(pace)
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                payload = json.loads(resp.read().decode())
            if use_cache:
                CACHE_DIR.mkdir(parents=True, exist_ok=True)
                cached.write_text(json.dumps(payload))
            return payload
        except urllib.error.HTTPError as exc:
            # 404 from openFDA means "no matching records", which is a real answer.
            if exc.code == 404:
                if use_cache:
                    CACHE_DIR.mkdir(parents=True, exist_ok=True)
                    cached.write_text(json.dumps(None))
                return None
            last = exc
            if exc.code == 429:          # rate limited: back off hard
                time.sleep(5 * (attempt + 1))
            else:
                time.sleep(1.5 * (attempt + 1))
        except Exception as exc:          # noqa: BLE001 - network is broadly flaky
            last = exc
            time.sleep(1.5 * (attempt + 1))

    raise FetchError(f"{url} failed after {tries} attempts: {last}")
