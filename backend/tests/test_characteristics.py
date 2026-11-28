import math

import pytest

from app.characteristics import CHARACTERISTICS, build, verdict
from app.measure import aggregate, from_raw
from app.models import Sample


def square(lng=0.62, lat=41.61, side=60):
    d_lat = side / 111_320
    d_lng = side / (111_320 * math.cos(math.radians(lat)))
    return {"type": "Polygon", "coordinates": [[[lng, lat], [lng + d_lng, lat], [lng + d_lng, lat + d_lat],
                                                [lng, lat + d_lat], [lng, lat]]]}


def ok(v, unit=None):
    return {"value": v, "status": "ok", "unit": unit, "source": "Test source (detail)", "dataset_vintage": "2024"}


def make(sample_values: list[dict], centroid: dict | None = None, intent="house", cid="terrain"):
    poly = square()
    lng0, lat0 = poly["coordinates"][0][0]
    samples = [Sample(lng=lng0 + 0.0001 * (i + 1), lat=lat0 + 0.0001 * (i + 1), values=v) for i, v in enumerate(sample_values)]
    keys = {k for v in sample_values for k in v}
    ms = {k: aggregate(k, [ok(v[k]) if v.get(k) is not None else {"status": "absent", "value": None}
                           for v in sample_values]) for k in keys}
    for k, raw in (centroid or {}).items():
        ms[k] = from_raw(k, raw)
    return build(cid, polygon=poly, centroid=(lng0 + 0.0002, lat0 + 0.0002), samples=samples, spacing_m=15,
                 measurements=ms, intent=intent)


def deg(pct):
    return math.degrees(math.atan(pct / 100))


def test_terrain_flat_is_good_and_has_cells():
    r = make([{"slope_deg": deg(3)}, {"slope_deg": deg(5)}])
    assert r.status == "good" and r.metric == "4%"
    assert r.layer and len(r.layer.features["features"]) == 2
    assert r.source_line.startswith("Source: Test source · 2024")


def test_terrain_steep_is_flag():
    r = make([{"slope_deg": deg(40)}, {"slope_deg": deg(35)}])
    assert r.status == "flag"


def test_terrain_some_steep_is_look():
    r = make([{"slope_deg": deg(5)}, {"slope_deg": deg(6)}, {"slope_deg": deg(30)}])
    assert r.status == "look"


def test_terrain_without_data_is_unknown():
    r = make([{"slope_deg": None}])
    assert r.status == "unknown"


def test_flood_inside_is_flag_with_depth():
    r = make([{"within_floodplain_jrc": True}, {"within_floodplain_jrc": False}], cid="flood",
             centroid={})
    assert r.status == "flag" and r.metric == "50%"
    assert len(r.layer.features["features"]) == 1


def test_flood_dry_but_close_is_look():
    r = make([{"within_floodplain_jrc": False, "flood_cell_distance_100y_jrc_m": 116}], cid="flood")
    assert r.status == "look" and "116 m" in r.summary


def test_flood_dry_is_good():
    r = make([{"within_floodplain_jrc": False}], cid="flood")
    assert r.status == "good"


def test_electricity_uses_centroid_measurements():
    r = make([], cid="electricity", centroid={"nearest_substation_distance_m": ok(1154, "m"),
                                              "nearest_hv_line_distance_m": ok(3578, "m"),
                                              "nearest_hv_line_voltage_kv": ok(220, "kV")})
    assert r.status == "good" and r.metric == "1.2 km"
    assert any(m.key == "nearest_substation_distance_m" for m in r.measurements)


def test_water_is_always_unknown():
    assert make([], cid="water").status == "unknown"


def test_land_cover_is_never_a_pass():
    r = make([{"land_cover_class": "built_up"}], cid="land")
    assert r.status == "unknown" and r.metric == "Built up"


def test_protected_inside_is_flag():
    r = make([{"intersects_natura2000": True}], cid="protected",
             centroid={"nearest_natura2000_distance_m": ok(0, "m")})
    assert r.status == "flag"


def test_intent_changes_thresholds():
    vals = [{"elevation_m": 100}, {"elevation_m": 112}]
    assert make(vals, cid="elevation", intent="house").status == "look"
    assert make(vals, cid="elevation", intent="agricultural").status == "good"


@pytest.mark.parametrize("c", CHARACTERISTICS, ids=lambda c: c.id)
def test_every_characteristic_handles_no_data(c):
    r = make([], cid=c.id)
    assert r.status == "unknown"
    text = " ".join([r.summary, r.meaning, r.metric_caption] + [a + b for a, b in r.rows]).lower()
    assert "buildable" not in text.replace("urban, buildable or rural", "")


def test_verdict_wording():
    good = make([{"slope_deg": deg(2)}])
    flag = make([{"slope_deg": deg(40)}])
    unknown = make([], cid="water")
    assert verdict([good]).label == "Meets all criteria"
    assert verdict([good, unknown]).label == "Meets criteria with points to look at"
    assert verdict([good, flag]).label == "Deal-breaker failed"
    assert verdict([unknown]).label == "Not enough data"
    assert verdict([good, flag, unknown]).summary == "1 good · 0 to look at · 1 red flag · 1 no data"


def test_result_serialises_in_camel_case():
    data = make([{"slope_deg": 1}]).model_dump(by_alias=True)
    assert "metricCaption" in data and "sourceLine" in data
