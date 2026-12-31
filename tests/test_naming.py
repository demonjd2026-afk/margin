"""Name normalisation must never merge two different ingredients."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from margin.naming import is_combination, normalise


def test_strips_salt_forms():
    assert normalise("Metformin Hcl") == "metformin"
    assert normalise("Amlodipine Besylate") == "amlodipine"
    assert normalise("Metoprolol Succinate") == "metoprolol"


def test_keeps_multiword_ingredients_intact():
    assert normalise("Insulin Glargine") == "insulin glargine"


def test_distinct_ingredients_never_collide():
    names = ["Metoprolol Succinate", "Metoprolol Tartrate", "Metformin Hcl"]
    keys = {normalise(n) for n in names}
    # succinate and tartrate are the same ingredient; metformin is not.
    assert "metformin" in keys and "metoprolol" in keys


def test_combination_products_are_flagged():
    assert is_combination("Sitagliptin-Metformin Hcl")
    assert not is_combination("Furosemide")


def test_handles_empty_input():
    assert normalise("") == ""
    assert normalise(None) == ""


def test_brand_lookup_keeps_the_pure_ingredient(monkeypatch):
    from margin import brands

    answers = {"Ozempic": "semaglutide", "insulin": "insulin, regular, human",
               "Entresto": "sacubitril and valsartan", "metformin": "metformin"}
    monkeypatch.setattr(brands, "_via_rxnorm", answers.get)
    monkeypatch.setattr(brands, "_via_openfda", lambda name: "wrong form")
    monkeypatch.setattr(brands, "_memo", {})
    assert brands.to_ingredient("Ozempic") == "semaglutide"
    assert brands.to_ingredient("Entresto") == "sacubitril and valsartan"
    assert brands.to_ingredient("insulin") is None
    assert brands.to_ingredient("metformin") is None
