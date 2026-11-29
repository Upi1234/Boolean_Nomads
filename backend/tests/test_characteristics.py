import math

import pytest

from app.characteristics import CHARACTERISTICS, build, verdict
from app.measure import aggregate, from_raw, with_team_values
from app.models import Sample, TeamValue


def square(lng=0.62, lat=41.61, side=60):
    d_lat = side / 111_320
    d_lng = side / (111_320 * math.cos(math.radians(lat)))
    return {"type": "Polygon", "coordinates": [[[lng, lat], [lng + d_lng, lat], [lng + d_lng, lat + d_lat],
                                                [lng, lat + d_lat], [lng, lat]]]}


def ok(v, unit=None):
    return {"value": v, "status": "ok", "unit": unit, "source": "Test source (detail)", "dataset_vintage": "2024"}


def make(sample_values: list[dict], centroid: dict | None = None, intent="house", cid="terrain",
         team: dict | None = None, criteria=None):
    poly = square()
    lng0, lat0 = poly["coordinates"][0][0]
    samples = [Sample(lng=lng0 + 0.0001 * (i + 1), lat=lat0 + 0.0001 * (i + 1), values=v) for i, v in enumerate(sample_values)]
    keys = {k for v in sample_values for k in v}
    ms = {k: aggregate(k, [ok(v[k]) if v.get(k) is not None else {"status": "absent", "value": None}
                           for v in sample_values]) for k in keys}
    for k, raw in (centroid or {}).items():
        ms[k] = from_raw(k, raw)
    ms = with_team_values(ms, {k: TeamValue(key=k, value=v, author="Marta", entered_at="2026-11-28T10:00:00+00:00")
                               for k, v in (team or {}).items()})
    return build(cid, polygon=poly, centroid=(lng0 + 0.0002, lat0 + 0.0002), samples=samples, spacing_m=15,
                 measurements=ms, intent=intent, criteria=criteria)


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
    assert "buildable" not in text


def test_verdict_wording():
    good = make([{"slope_deg": deg(2)}])
    flag = make([{"slope_deg": deg(40)}])
    unknown = make([], cid="water")
    assert verdict([good]).label == "Meets all criteria"
    assert verdict([good, unknown]).label == "Meets criteria with points to look at"
    assert verdict([good, flag]).label == "Deal-breaker failed"
    assert verdict([unknown]).label == "Not enough data"
    assert verdict([good, flag, unknown]).summary == "1 good · 0 to look at · 1 red flag · 1 no data · deal-breaker: Terrain & slope"


def test_a_red_flag_outside_the_dealbreakers_is_a_point_to_look_at():
    far = make([], cid="electricity", centroid={"nearest_substation_distance_m": ok(12_000, "m")})
    good = make([{"slope_deg": deg(2)}])
    assert far.status == "flag"
    assert verdict([good, far]).label == "Meets criteria with points to look at"
    assert verdict([good, far], dealbreakers=["electricity"]).label == "Deal-breaker failed"


def test_a_dealbreaker_without_data_is_not_enough_data():
    good = make([{"slope_deg": deg(2)}])
    no_flood = make([], cid="flood")
    assert verdict([good, no_flood]).label == "Not enough data"
    assert verdict([good, no_flood], dealbreakers=[]).label == "Meets criteria with points to look at"


def test_terrain_mostly_steep_is_flag_even_under_the_median_line():
    # Carrer de Can Bosch 101, Rubí: median 26% (under the 30% line), 8 of 13 points over 25%.
    pcts = [26, 26, 27, 28, 30, 31, 33, 26, 20, 18, 15, 22, 24]
    r = make([{"slope_deg": deg(p)} for p in pcts])
    assert r.status == "flag"
    assert "Most of the drawn area is steep: 8 of 13 sample points" in r.meaning


def test_terrain_look_says_how_much_is_steep():
    r = make([{"slope_deg": deg(5)}, {"slope_deg": deg(6)}, {"slope_deg": deg(30)}])
    assert r.status == "look" and r.meaning.startswith("1 of 3 sample points are steeper than 25%")


def test_source_without_a_date_says_so():
    r = make([{"slope_deg": deg(3)}])
    r2 = build_with_raw("slope_deg", {"value": deg(3), "status": "ok", "source": "ICGC terrain model 2 m (MDT 2 m)"})
    assert r.source_line == "Source: Test source · 2024"
    assert r2.source_line == "Source: ICGC terrain model 2 m · date not given"


def build_with_raw(key, raw):
    poly = square()
    lng0, lat0 = poly["coordinates"][0][0]
    s = Sample(lng=lng0 + 0.0001, lat=lat0 + 0.0001, values={key: raw["value"]})
    return build("terrain", polygon=poly, centroid=(lng0 + 0.0002, lat0 + 0.0002), samples=[s], spacing_m=15,
                 measurements={key: aggregate(key, [raw])}, intent="house")


def test_grid_capacity_is_labelled_as_large_loads_only():
    r = make([], cid="electricity", centroid={"nearest_substation_distance_m": ok(3653, "m"),
                                              "grid_capacity_available_mw": ok(0.0, "MW"),
                                              "grid_capacity_substation_name": ok("RUBI")})
    assert ("Capacity for large new loads (CNMC, informative)", "0.0 MW at the RUBI node") in r.rows
    assert "does not say whether a house can be connected" in r.meaning


def test_road_a_main_road_2_km_away_is_fine_for_a_house():
    centroid = {"nearest_major_road_distance_m": ok(2262, "m"), "nearest_major_road_name": ok("C-16")}
    assert make([], cid="road", centroid=centroid).status == "good"
    assert make([], cid="road", centroid=centroid, intent="agricultural").status == "look"


def test_road_says_it_measures_main_roads_only():
    r = make([], cid="road", centroid={"nearest_major_road_distance_m": ok(513, "m")})
    assert r.summary == "Main road 513 m"
    assert "not the street at the plot edge" in r.meaning and "local streets are not in the data" in r.meaning
    named = make([], cid="road", centroid={"nearest_major_road_distance_m": ok(2262, "m"), "nearest_major_road_name": ok("C-16")})
    assert named.summary == "Main road C-16 · 2.3 km"


def test_road_uses_the_team_access_and_takes_the_worst():
    centroid = {"nearest_major_road_distance_m": ok(2262, "m")}
    r = make([], cid="road", centroid=centroid, team={"team.road_access": "unpaved"})
    assert r.status == "look"
    assert ("Access to the plot", "Unpaved track at the plot (entered by Marta)") in r.rows
    assert make([], cid="road", centroid=centroid, team={"team.road_access": "none"}).status == "flag"
    assert make([], cid="road", team={"team.road_access": "paved"}).status == "good"


def test_water_from_team_values_and_unknown_while_one_is_missing():
    assert make([], cid="water", team={"team.water_connection": "at_the_plot"}).status == "unknown"
    r = make([], cid="water", team={"team.water_connection": "at_the_plot", "team.sewer_connection": "at_the_plot"})
    assert r.status == "good" and r.source_line == "Source: Entered by Marta · 2026-11-28"
    r = make([], cid="water", team={"team.water_connection": "at_the_plot", "team.sewer_connection": "none"})
    assert r.status == "flag" and r.metric == "None"


def test_team_planning_class_never_makes_land_a_pass():
    r = make([{"land_cover_class": "shrubland"}], cid="land", team={"team.planning_class": "urban"})
    assert r.status == "unknown"
    assert ("Planning class", "Urban (entered by Marta)") in r.rows
    assert "does not say whether building is permitted" in r.meaning
    assert "buildable" not in (r.summary + r.meaning).lower()


def test_cards_talk_about_the_drawn_area():
    for c in CHARACTERISTICS:
        r = make([], cid=c.id)
        assert "this plot" not in (r.summary + r.meaning + r.metric_caption)


def test_result_serialises_in_camel_case():
    data = make([{"slope_deg": 1}]).model_dump(by_alias=True)
    assert "metricCaption" in data and "sourceLine" in data
