"""How the service behaves when it is asked for something odd."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from fastapi.testclient import TestClient

from margin import api


@pytest.fixture
def web(monkeypatch):
    monkeypatch.setattr(api, "_asked", type(api._asked)())
    return TestClient(api.app, follow_redirects=False)


@pytest.mark.parametrize("path", ["/", "/check", "/method", "/drug/metformin", "/api/health"])
def test_monitors_can_use_head(web, path):
    assert web.head(path).status_code == 200


def test_unknown_page_is_a_page_and_still_a_404(web):
    answer = web.get("/nowhere")
    assert answer.status_code == 404 and "<html" in answer.text
    assert web.get("/api/nowhere").json() == {"detail": "Not Found"}


def test_trailing_slash_goes_to_the_page_and_never_elsewhere(web):
    assert web.get("/check/").headers["location"] == "/check"
    for path in ("//example.com/", "///example.com/"):
        assert not web.get("http://testserver" + path).headers.get("location", "/").startswith("//")


def test_bad_input_is_not_repeated_back(web):
    answer = web.post("/api/protocol", json={"text": "secret" * 6000})
    assert answer.status_code == 422 and "secret" not in answer.text
    assert web.post("/api/protocol", json={}).json()["detail"].startswith("Paste at least")


def test_oversized_body_is_refused_unread(web):
    assert web.post("/api/protocol", content=b"x" * 300_000).status_code == 413


def test_one_address_cannot_take_the_whole_server(web, monkeypatch):
    monkeypatch.setattr(api.protocol, "check", lambda *_: {"lines": [1]})
    monkeypatch.setattr(api, "model", lambda: None)
    draft = {"text": "Exclusion Criteria:\n- renal failure of any kind"}
    codes = [web.post("/api/protocol", json=draft).status_code for _ in range(api.HEAVY_PER_MINUTE + 2)]
    assert codes[0] == 200 and codes[-1] == 429
    other = web.post("/api/protocol", json=draft, headers={"cf-connecting-ip": "192.0.2.7"})
    assert other.status_code == 200


def test_survey_combination_is_found_in_either_spelling():
    assert api._users("sacubitril and valsartan") == api._data["users"]["sacubitril-valsartan"]
