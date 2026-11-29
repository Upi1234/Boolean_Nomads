"""Fixes from the backend review: static files, lost writes, Locatan failures, units, call count."""

import asyncio

import httpx
import pytest

from app import characteristics, locatan, store
from app.fields import BY_KEY, SAMPLE_KEYS
from app.main import static_file
from app.measure import check_team_unit
from app.models import ProjectCreate, TeamValue

from .test_api import client, corners  # noqa: F401  (fixture)
from .test_characteristics import deg, make


# ---------- 1. static files never leave frontend/dist ----------


def test_static_file_stays_inside_dist(tmp_path):
    dist = tmp_path / "frontend" / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("app")
    (dist / "assets" / "a.js").write_text("js")
    (tmp_path / "backend").mkdir()
    (tmp_path / "backend" / ".env").write_text("LOCATAN_API_KEY=secret")
    index = (dist / "index.html").resolve()
    assert static_file(dist, "assets/a.js") == (dist / "assets" / "a.js").resolve()
    for evil in ["../../backend/.env", "..\\..\\backend\\.env", "assets/../../../backend/.env",
                 str((tmp_path / "backend" / ".env").resolve())]:
        assert static_file(dist, evil) == index
    assert static_file(dist, "") == index and static_file(dist, "project/abc") == index


# ---------- 2. a slow analysis never overwrites what others saved meanwhile ----------


def test_team_value_entered_during_an_analysis_survives(client, monkeypatch):  # noqa: F811
    pid = client.post("/api/projects", json={"vertices": corners()}).json()["id"]

    async def slow_fetch(c, points, fields, timeout=locatan.TIMEOUT_S):
        # Someone else saves while this request waits for Locatan.
        def other(p):
            p.team_values["team.road_access"] = TeamValue(key="team.road_access", value="paved", author="Marta",
                                                          entered_at="2026-11-29T07:00:00+00:00")
            p.name = "Renamed meanwhile"
        store.update_project(pid, other)
        return [({k: {"value": 2.0, "status": "ok", "source": "ICGC"} if k == "slope_deg" else {"value": None, "status": "absent"}
                  for k in fields}, None) for _ in points]

    monkeypatch.setattr(locatan, "fetch_points", slow_fetch)
    body = client.post(f"/api/projects/{pid}/results", json={"ids": ["terrain", "road"]}).json()
    p = client.get(f"/api/projects/{pid}").json()
    assert p["name"] == "Renamed meanwhile"
    assert p["team_values"]["team.road_access"]["value"] == "paved"
    assert body["results"]["road"]["rows"][0] == ["Access to the plot", "Paved road at the plot (entered by Marta)"]
    assert p["measurements"]["slope_deg"]["status"] == "ok"


def test_parallel_single_cards_keep_each_other(client):  # noqa: F811
    pid = client.post("/api/projects", json={"vertices": corners()}).json()["id"]
    for cid in ("terrain", "water", "road"):
        assert client.post(f"/api/projects/{pid}/characteristics/{cid}", json={}).status_code == 200
    assert set(client.get(f"/api/projects/{pid}").json()["results"]) == {"terrain", "water", "road"}


# ---------- 6. Locatan not answering is said plainly ----------


def test_locatan_down_says_try_again(client, monkeypatch):  # noqa: F811
    async def down(c, points, fields, timeout=locatan.TIMEOUT_S):
        return [({k: {"value": None, "status": "failed", "notes": "Locatan rate limit reached; retry in a minute"}
                  for k in fields}, None) for _ in points]

    monkeypatch.setattr(locatan, "fetch_points", down)
    pid = client.post("/api/projects", json={"vertices": corners()}).json()["id"]
    body = client.post(f"/api/projects/{pid}/results", json={"ids": ["terrain", "electricity"]}).json()
    assert "Locatan did not answer for the sample points" in body["error"]
    assert "centre point" in body["error"] and "again in a minute" in body["error"]
    assert body["results"]["terrain"]["summary"] == "Locatan did not answer"
    assert "rate limit" in body["results"]["terrain"]["meaning"]
    assert client.get(f"/api/projects/{pid}").json()["analysis_error"] == body["error"]


def test_non_json_answer_is_a_clear_error(tmp_path):
    store.reset(tmp_path / "test.db")

    async def run():
        transport = httpx.MockTransport(lambda req: httpx.Response(200, text="<html>maintenance</html>"))
        async with httpx.AsyncClient(transport=transport) as c:
            return await locatan.fetch_points(c, [(0.62, 41.61)], ["slope_deg"])

    old = locatan.config.LOCATAN_API_KEY
    locatan.config.LOCATAN_API_KEY = "test"
    try:
        (fields, _), = asyncio.run(run())
    finally:
        locatan.config.LOCATAN_API_KEY = old
    assert fields["slope_deg"]["status"] == "failed"
    assert "not valid JSON" in fields["slope_deg"]["notes"]


# ---------- 3. demo mode: a redrawn plot still finds the saved answers ----------


def test_demo_mode_uses_the_nearest_saved_point(monkeypatch):
    fields = ["slope_deg"]
    saved = {locatan.cache_key(2.0055, 41.5076, fields): {"fields": {"slope_deg": {"value": 14, "status": "ok", "notes": "Horn."}}}}
    monkeypatch.setattr(locatan, "_fixtures", saved)
    near = locatan._fixture_near(2.00553, 41.50762, fields)  # ~3 m away
    assert near["fields"]["slope_deg"]["value"] == 14
    assert near["fields"]["slope_deg"]["notes"] == "Horn. Demo mode: saved answer from a point 3 m away"
    assert locatan._fixture_near(2.0065, 41.5076, fields) is None  # ~83 m away: no guess
    assert locatan._fixture_near(2.0055, 41.5076, ["elevation_m"]) is None  # other field set


# ---------- 8. two calls per plot, asked at the same time ----------


def test_card_centroid_keys_are_real_and_fit_one_call():
    assert all(k in BY_KEY for k in characteristics.CARD_CENTROID_KEYS)
    assert len(characteristics.CARD_CENTROID_KEYS) <= 50


def test_a_full_selection_makes_two_locatan_calls(client, monkeypatch):  # noqa: F811
    calls = []

    async def count(c, points, fields, timeout=locatan.TIMEOUT_S):
        calls.append((len(points), len(fields)))
        return [({k: {"value": None, "status": "absent"} for k in fields}, None) for _ in points]

    monkeypatch.setattr(locatan, "fetch_points", count)
    pid = client.post("/api/projects", json={"vertices": corners()}).json()["id"]
    ids = [c.id for c in characteristics.CHARACTERISTICS]
    client.post(f"/api/projects/{pid}/results", json={"ids": ids})
    assert sorted(f for _, f in calls) == sorted([len(SAMPLE_KEYS), len(characteristics.CARD_CENTROID_KEYS)])


# ---------- 5. team corrections reach the cards that read sample points ----------


def test_team_slope_decides_the_terrain_card():
    steep = [{"slope_deg": deg(40)}, {"slope_deg": deg(45)}]
    assert make(steep).status == "flag"
    r = make(steep, team={"slope_deg": deg(5)})
    assert r.status == "good" and r.summary == "5% slope (entered by Marta)"
    assert r.layer is None
    assert any(row[0] == "Terrain model, steepest point (replaced)" for row in r.rows)


def test_team_flood_correction_wins_over_the_maps():
    wet = [{"within_floodplain_jrc": True}]
    assert make(wet, cid="flood").status == "flag"
    r = make(wet, cid="flood", team={"within_floodplain_jrc": False})
    assert r.status == "good" and r.metric == "0%" and r.layer is None
    assert r.summary == "Does not flood (entered by Marta)"


def test_team_natura_and_land_cover_corrections():
    r = make([{"intersects_natura2000": True}], cid="protected", team={"intersects_natura2000": False})
    assert r.status == "good" and r.metric == "0%" and r.layer is None
    r = make([{"land_cover_class": "shrubland"}], cid="land", team={"land_cover_class": "built_up"})
    assert ("Land cover", "built up (entered by Marta)") in r.rows


# ---------- 9. no hidden apartment-block criteria ----------


def test_new_project_has_no_criteria_until_the_team_sets_them(client):  # noqa: F811
    p = client.post("/api/projects", json={"vertices": corners()}).json()
    assert p["rules"] == [] and p["preset"] is None and p["checks"] == []
    p = client.put(f"/api/projects/{p['id']}", json={"preset": "apartment_block"}).json()
    assert len(p["rules"]) == 8


# ---------- 10 and 11. units and shapes ----------


def test_units_must_match():
    assert check_team_unit("team.plot_area_m2", 1025, None, None) == (1025, "m2")
    assert check_team_unit("team.plot_area_m2", 1025, "m²", None) == (1025, "m2")
    assert check_team_unit("team.plot_area_m2", 0.1, "ha", None) == (1000.0, "m2")
    assert check_team_unit("slope_deg", 4, "°", "deg") == (4, "deg")
    assert check_team_unit("slope_deg", 4, None, "deg") == (4, "deg")
    for key, unit, loc in [("team.plot_area_m2", "ft2", None), ("team.road_access", "m", None), ("slope_deg", "%", "deg")]:
        with pytest.raises(ValueError):
            check_team_unit(key, 1, unit, loc)


def test_area_entered_in_hectares_is_converted(client):  # noqa: F811
    pid = client.post("/api/projects", json={"vertices": corners()}).json()["id"]
    p = client.put(f"/api/projects/{pid}/values/team.plot_area_m2", json={"value": 0.36, "unit": "ha", "author": "A"}).json()
    assert p["team_values"]["team.plot_area_m2"]["value"] == pytest.approx(3600)
    assert p["area"]["note"] is None
    r = client.put(f"/api/projects/{pid}/values/team.plot_area_m2", json={"value": 3600, "unit": "ft2", "author": "A"})
    assert r.status_code == 422


def test_polygon_and_vertices_together_are_refused():
    ring = corners() + [corners()[0]]
    with pytest.raises(ValueError, match="not both"):
        ProjectCreate(polygon={"type": "Polygon", "coordinates": [ring]}, vertices=corners())
