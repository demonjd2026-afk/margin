"""Eligibility logic decides what counts as adult evidence."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from margin.sources.ctgov import Trial


def make(min_age=None, max_age=None, interventions=()):
    return Trial("NCT0", "t", "COMPLETED", "PHASE3", 100, min_age, max_age, interventions)


def test_open_window_admits_everyone():
    assert make().admits(75) and make().admits(18)


def test_upper_cap_excludes_above_it():
    assert not make(18, 65).admits(75)
    assert make(18, 65).admits(64)


def test_paediatric_trial_is_not_adult_evidence():
    assert not make(2, 17).is_adult_trial


def test_adult_trial_with_a_cap_is_still_adult_evidence():
    t = make(18, 65)
    assert t.is_adult_trial and t.caps_age and not t.admits(75)


def test_intervention_must_name_the_drug():
    assert make(interventions=("Furosemide 40mg",)).studies("furosemide")
    assert not make(interventions=("Placebo",)).studies("furosemide")


def test_empty_ingredient_never_matches():
    assert not make(interventions=("Anything",)).studies("")
