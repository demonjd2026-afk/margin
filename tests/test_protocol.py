"""Reading criteria, and the service around it."""
import pytest
from fastapi.testclient import TestClient

from margin import api
from margin.criteria import Criterion, split_criteria, upper_age

TEXT = """Inclusion Criteria:
* Adults aged 18 to 70 years with type 2 diabetes
Exclusion Criteria:
* eGFR below 60 mL/min
* Known allergy to the study drug"""


@pytest.fixture(scope="module")
def client():
    with TestClient(api.app) as c:
        yield c


def test_sections_and_bullets():
    found = split_criteria(TEXT)
    assert [c.section for c in found] == ["inclusion", "exclusion", "exclusion"]
    assert found[1].text == "eGFR below 60 mL/min"


@pytest.mark.parametrize("section,text,expected", [
    ("inclusion", "Age 18-75", 75),
    ("inclusion", "18 Years to 80 Years", 80),
    ("inclusion", "Patients 40 years and above", None),
    ("inclusion", "Body weight 50 to 90 kg", None),
    ("inclusion", "HbA1c 7 to 10", None),
    ("exclusion", "Age > 80 years", 80),
])
def test_upper_age(section, text, expected):
    assert upper_age(Criterion(section, text)) == expected


def test_protocol_flags_the_right_lines(client):
    r = client.post("/api/protocol", json={"text": TEXT}).json()
    kinds = [[f["type"] for f in line["flags"]] for line in r["lines"]]
    assert kinds == [["age"], ["kidney"], []]


def test_protocol_rejects_bad_input(client):
    assert client.post("/api/protocol", json={"text": "short"}).status_code == 422
    assert client.post("/api/protocol", json={"text": "x" * 30_001}).status_code == 422
    assert client.get("/api/trial/..%2Fetc").status_code in (400, 404)
    assert client.get("/api/trial/NCT1").status_code == 400


def test_drug_and_summary(client):
    d = client.get("/api/drug/Atorvastatin Calcium").json()
    assert d["key"] == "atorvastatin" and d["users"]["share65"] > d["enrolled"]["share65"]
    s = client.get("/api/summary").json()
    assert s["evaluation"]["model"]["f1"] > s["evaluation"]["keywords"]["f1"]


def test_pages_cannot_be_framed_or_run_foreign_scripts(client):
    h = client.get("/").headers
    assert "default-src 'self'" in h["content-security-policy"]
    assert "frame-ancestors 'none'" in h["content-security-policy"]


def test_every_page_has_a_clean_address(client):
    for path in ("/", "/check", "/method", "/drug/atorvastatin", "/check/NCT00805311"):
        r = client.get(path)
        assert r.status_code == 200 and "<title>Margin" in r.text
    assert client.get("/api/nothing-here").status_code == 404
