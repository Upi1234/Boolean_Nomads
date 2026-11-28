from app.measure import from_raw
from app.models import Measurement, Rule
from app.rules import evaluate, evaluate_rule, preset_rules, verdict


def m(key, value, status="ok"):
    return from_raw(key, {"value": value, "status": status})


def rule(**kw):
    base = dict(id="r", field_key="slope_deg", op="<=", threshold=6, kind="dealbreaker", label="Slope")
    base.update(kw)
    return Rule(**base)


def test_numeric_pass_and_fail():
    assert evaluate_rule(rule(), m("slope_deg", 3)).result == "pass"
    assert evaluate_rule(rule(), m("slope_deg", 7.9)).result == "fail"


def test_missing_data_is_unknown_never_pass():
    for status in ("absent", "out_of_coverage", "failed", "licence_restricted"):
        assert evaluate_rule(rule(), m("slope_deg", None, status)).result == "unknown"
    assert evaluate_rule(rule(), None).result == "unknown"


def test_boolean_rule():
    r = rule(field_key="within_floodplain_jrc", op="==", threshold=False)
    assert evaluate_rule(r, m("within_floodplain_jrc", False)).result == "pass"
    assert evaluate_rule(r, m("within_floodplain_jrc", True)).result == "fail"


def test_class_rule_uses_order():
    r = rule(field_key="wildfire_static_risk_class", threshold="moderate")
    assert evaluate_rule(r, m("wildfire_static_risk_class", "low")).result == "pass"
    assert evaluate_rule(r, m("wildfire_static_risk_class", "moderate")).result == "pass"
    assert evaluate_rule(r, m("wildfire_static_risk_class", "high")).result == "fail"
    assert evaluate_rule(r, m("wildfire_static_risk_class", "extreme")).result == "unknown"


def test_type_mismatch_is_unknown():
    assert evaluate_rule(rule(), m("slope_deg", "steep")).result == "unknown"


def test_disabled_rules_are_skipped():
    rs = [rule(), rule(id="b", enabled=False)]
    assert len(evaluate(rs, {"slope_deg": m("slope_deg", 1)})) == 1


def _checks(values: dict):
    ms: dict[str, Measurement] = {k: m(k, v) if v is not None else m(k, None, "failed") for k, v in values.items()}
    return evaluate(preset_rules("apartment_block"), ms)


GOOD = {
    "within_floodplain_jrc": False, "slope_deg": 1, "wildfire_static_risk_class": "low",
    "intersects_natura2000": False, "distance_to_nearest_seveso_m": 3435,
    "nearest_major_road_distance_m": 438, "nearest_substation_distance_m": 1154, "nearest_school_distance_m": 174,
}


def test_verdict_all_met():
    v = verdict(_checks(GOOD))
    assert v.label == "Meets all criteria" and v.summary == "Meets 8 of 8 criteria"


def test_verdict_dealbreaker_failed_names_it():
    v = verdict(_checks({**GOOD, "within_floodplain_jrc": True}))
    assert v.label == "Deal-breaker failed"
    assert v.summary == "Meets 7 of 8 criteria, 1 deal-breaker failed: Not in river floodplain"


def test_verdict_preference_failed():
    v = verdict(_checks({**GOOD, "nearest_school_distance_m": 1500}))
    assert v.label == "Meets criteria with points to look at"


def test_verdict_unknown_dealbreaker_is_not_enough_data():
    v = verdict(_checks({**GOOD, "slope_deg": None}))
    assert v.label == "Not enough data"


def test_verdict_never_says_buildable():
    for values in (GOOD, {**GOOD, "slope_deg": 30}, {k: None for k in GOOD}):
        v = verdict(_checks(values))
        assert "buildable" not in (v.label + v.summary).lower()
