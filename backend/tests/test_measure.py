from app.measure import aggregate, describe, from_raw


def ok(value, unit=None, **kw):
    return {"value": value, "status": "ok", "unit": unit, "source": "Src", **kw}


def absent():
    return {"value": None, "status": "absent", "source": "Src", "notes": "dry"}


def test_slope_takes_the_max_and_keeps_range():
    m = aggregate("slope_deg", [ok(0.9, "deg"), ok(3.2, "deg"), ok(1.1, "deg")])
    assert m.status == "ok" and m.value == 3.2
    assert m.aggregate.min == 0.9 and m.aggregate.max == 3.2 and m.aggregate.n_ok == 3
    assert "Max 3.2°" in describe(m)


def test_floodplain_any_true_wins():
    m = aggregate("within_floodplain_jrc", [ok(False), ok(True), ok(False)])
    assert m.value is True


def test_floodplain_all_false():
    m = aggregate("within_floodplain_jrc", [ok(False), ok(False)])
    assert m.value is False and m.status == "ok"


def test_flood_depth_ignores_absent_samples():
    m = aggregate("flood_depth_100y_m", [absent(), ok(2.95, "m"), absent()])
    assert m.status == "ok" and m.value == 2.95 and m.aggregate.n_ok == 1 and m.aggregate.n == 3


def test_all_absent_stays_absent():
    m = aggregate("flood_depth_100y_m", [absent(), absent()])
    assert m.status == "absent" and m.value is None


def test_failed_and_absent_reports_absent():
    m = aggregate("flood_zone", [{"status": "failed", "value": None}, absent()])
    assert m.status == "absent"


def test_worst_class():
    m = aggregate("wildfire_static_risk_class", [ok("low"), ok("high"), ok("moderate")])
    assert m.value == "high"


def test_unknown_class_counts_as_worst():
    m = aggregate("wildfire_static_risk_class", [ok("low"), ok("extreme")])
    assert m.value == "extreme"


def test_distinct_land_cover():
    m = aggregate("land_cover_class", [ok("built_up"), ok("built_up"), ok("bare")])
    assert m.value == "built_up" and m.aggregate.distinct == {"built_up": 2, "bare": 1}


def test_min_distance():
    m = aggregate("water_distance_m", [ok(260, "m"), ok(90, "m")])
    assert m.value == 90


def test_from_raw_ok_without_value_is_absent():
    m = from_raw("nearest_school_name", {"status": "ok", "value": None})
    assert m.status == "absent"


def test_from_raw_unknown_status_is_failed():
    assert from_raw("seismic_pga_g", {"status": "weird"}).status == "failed"
    assert from_raw("seismic_pga_g", None).status == "failed"


def test_describe_distance():
    m = from_raw("nearest_airport_distance_m", ok(12502, "m"))
    assert describe(m) == "12.5 km"
    m = from_raw("nearest_school_distance_m", ok(174, "m"))
    assert describe(m) == "174 m"
