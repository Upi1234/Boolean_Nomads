"""Report charts: built only from sample points and cited measurements, never invented."""

import math

from app.characteristics import _shares, build_charts, distance_chart, elevation_chart, slope_chart
from app.measure import aggregate, from_raw, with_team_values
from app.models import Sample, TeamValue

from .test_api import client, corners  # noqa: F401  (fixture)


def deg(pct):
    return math.degrees(math.atan(pct / 100))


def ok(v, unit=None, source="ICGC terrain model 2 m (MDT 2 m)", vintage="2024"):
    return {"value": v, "status": "ok", "unit": unit, "source": source, "dataset_vintage": vintage}


def samples_of(key, values, lng=2.0050, lat=41.5070, step=0.0001):
    return [Sample(lng=lng + step * i, lat=lat, values={key: v}) for i, v in enumerate(values)]


def test_shares_always_add_up_to_100():
    for counts in ([1, 1, 1], [8, 2, 2, 1], [13, 0, 0, 0], [3, 3, 3, 3], [1, 2]):
        assert sum(_shares(counts)) == 100
    assert _shares([1, 1, 1]) == [34, 33, 33]


def test_slope_chart_counts_the_sample_points():
    vals = [deg(p) for p in (3, 5, 10, 20, 30, 40)]
    ms = {"slope_deg": aggregate("slope_deg", [ok(v, "deg") for v in vals])}
    c = slope_chart(samples_of("slope_deg", vals), ms)
    assert [k.label for k in c.classes] == ["0–8%", "8–15%", "15–25%", ">25%"]
    assert [k.pct for k in c.classes] == [33, 17, 17, 33]  # 2, 1, 1, 2 of 6 points
    assert c.n == 6 and c.source == "ICGC terrain model 2 m · 2024 · 6 sample points"


def test_elevation_profile_runs_from_the_lowest_to_the_highest_point():
    s = samples_of("elevation_m", [212.0, 210.0, 215.5, 218.2])  # west → east, 0.0001° apart
    ms = {"elevation_m": aggregate("elevation_m", [ok(v, "m") for v in (212.0, 210.0, 215.5, 218.2)])}
    c = elevation_chart(s, ms)
    assert (c.min, c.max) == (210.0, 218.2)
    assert c.points[0] == (0.0, 212.0) and c.points[1][1] == 210.0  # sorted by distance along the line
    assert c.points[-1][1] == 218.2 and c.length == c.points[-1][0]
    assert 15 < c.length < 26  # 3 steps of ~8.3 m, minus the start offset of one step


def test_distance_chart_only_for_asked_characteristics_and_ok_values():
    ms = {
        "nearest_substation_distance_m": from_raw("nearest_substation_distance_m", ok(3653, "m", "OpenStreetMap power infrastructure")),
        "nearest_major_road_distance_m": from_raw("nearest_major_road_distance_m", ok(2262, "m", "OpenStreetMap points of interest")),
        "nearest_hv_line_distance_m": from_raw("nearest_hv_line_distance_m", {"status": "absent", "value": None}),
    }
    c = distance_chart(["electricity"], ms)
    assert [(i.label, i.metres) for i in c.items] == [("Substation", 3653)]
    c = distance_chart(["electricity", "road"], ms)
    assert [i.label for i in c.items] == ["Substation", "Main road"]
    assert distance_chart(["water"], ms) is None


def test_no_chart_without_data_or_when_the_team_corrected_the_field():
    assert build_charts(["terrain", "elevation", "electricity"], [], {}).model_dump() == {"slope": None, "elevation": None, "distances": None}
    vals = [deg(5), deg(30)]
    ms = {"slope_deg": aggregate("slope_deg", [ok(v, "deg") for v in vals])}
    team = with_team_values(ms, {"slope_deg": TeamValue(key="slope_deg", value=4.0, author="Marta", entered_at="2026-11-29T08:00:00+00:00")})
    assert slope_chart(samples_of("slope_deg", vals), team) is None


def test_results_response_carries_the_charts(client):  # noqa: F811
    pid = client.post("/api/projects", json={"vertices": corners()}).json()["id"]
    body = client.post(f"/api/projects/{pid}/results", json={"ids": ["terrain", "elevation", "road"]}).json()
    # The test fixture's fake Locatan answers slope 2° everywhere and nothing else.
    assert body["charts"]["slope"]["classes"][0] == {"label": "0–8%", "pct": 100, "color": "#7CC49A"}
    assert body["charts"]["elevation"] is None and body["charts"]["distances"] is None
    assert client.get(f"/api/projects/{pid}").json()["charts"]["slope"]["n"] > 0
