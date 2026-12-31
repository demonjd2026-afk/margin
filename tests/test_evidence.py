"""The measure itself: who counts, and when a difference is claimed."""
from margin.evidence import comparable_route, enrolled, pooled_share, verdict
from margin.sources.ctgov import Trial, enrolled_ages


def baseline(rows, groups=("Drug", "Total")):
    ids = [f"BG{i:03}" for i in range(len(groups))]
    return {"groups": [{"id": i, "title": g} for i, g in zip(ids, groups)],
            "measures": [{"title": "Age, Categorical", "unitOfMeasure": "Participants",
                          "classes": [{"categories": [
                              {"title": t, "measurements": [
                                  {"groupId": i, "value": str(v)} for i, v in zip(ids, vals)]}
                              for t, vals in rows.items()]}]}]}


ROWS = {"<=18 years": (0, 0), "Between 18 and 65 years": (30, 60), ">=65 years": (10, 40)}


def test_total_column_is_used_not_added_to_the_arms():
    assert enrolled_ages(baseline(ROWS)) == (40, 100)


def test_arms_are_summed_when_there_is_no_total():
    assert enrolled_ages(baseline(ROWS, ("Drug", "Placebo"))) == (50, 140)


def test_custom_age_bands_are_ignored_rather_than_guessed():
    assert enrolled_ages(baseline({"60 to 70": (5, 5), "70+": (5, 5)})) is None


def test_missing_counts_do_not_become_zero():
    rows = {**ROWS, ">=65 years": ("NA", "NA")}
    assert enrolled_ages(baseline(rows)) is None


def test_too_little_data_gives_no_estimate():
    assert enrolled([{"enrolled_65plus": 50, "enrolled_known": 100}] * 4) is None
    assert enrolled([{"enrolled_65plus": 1, "enrolled_known": 10}] * 6) is None


def test_interval_reflects_disagreement_between_trials():
    _, lo, hi = pooled_share([(0, 100), (100, 100), (0, 100), (100, 100), (50, 100)])
    assert hi - lo > 40


def test_no_difference_is_claimed_when_intervals_touch():
    assert verdict({"lo": 40, "hi": 60}, {"lo": 20, "hi": 45}) == "unclear"
    assert verdict({"lo": 50, "hi": 60}, {"lo": 20, "hi": 45}) == "under"
    assert verdict({"lo": 10, "hi": 15}, {"lo": 20, "hi": 45}) == "over"


def test_mixed_route_drugs_are_not_compared():
    assert comparable_route(0) and not comparable_route(41)


def test_healthy_volunteer_and_phase_one_trials_are_not_patient_trials():
    make = lambda **k: Trial("N", "t", "s", k.pop("phase", "PHASE3"), 1, 18, None, **k)
    assert make().is_patient_trial
    assert not make(phase="PHASE1").is_patient_trial
    assert not make(healthy_volunteers=True).is_patient_trial


def test_a_combination_needs_every_part():
    from margin.sources.ctgov import names_ingredient, Trial
    import dataclasses

    blank = {f.name: None for f in dataclasses.fields(Trial)}
    both = Trial(**{**blank, "interventions": ["Sacubitril/Valsartan 97/103 mg"]})
    one = Trial(**{**blank, "interventions": ["Valsartan 160 mg"]})
    assert names_ingredient("Valsartan 160 mg", "valsartan")
    assert both.studies("sacubitril and valsartan")
    assert not one.studies("sacubitril and valsartan")
