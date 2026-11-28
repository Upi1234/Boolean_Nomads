"""Team values and the area block: pure functions (measure.py) and the routes that use them."""

import pytest

from app.measure import area_summary, check_team_value, round_sig, team_measurement, with_team_values
from app.models import Measurement, TeamValue

from .test_api import client, corners  # noqa: F401  (fixture)


def tv(key, value, author="Anna", note=None, unit=None):
    return TeamValue(key=key, value=value, unit=unit, author=author, note=note, entered_at="2026-11-28T22:00:00+00:00")


def locatan(key="slope_deg", value=18.2):
    return Measurement(key=key, label="Slope", value=value, unit="deg", status="ok", source="ICGC")


# ---------- area ----------


@pytest.mark.parametrize("x, want", [(3827, 3800), (1025, 1000), (245, 250), (12_345, 12_000), (4491, 4500)])
def test_round_sig(x, want):
    assert round_sig(x) == want


def test_drawn_area_is_rounded_cited_and_low_confidence():
    a = area_summary(3827.4, None)
    assert a.drawn.value == 3800 and a.drawn.confidence == "low"
    assert a.drawn.source == "Computed from the outline drawn on the map"
    assert "not a surveyed or legal area" in a.drawn.notes
    assert a.stated is None and a.note is None


def test_stated_area_close_to_the_drawing_gives_no_note():
    stated = team_measurement(tv("team.plot_area_m2", 4491, note="Catastro"), None)
    assert area_summary(4100, stated).note is None  # 9% apart


def test_drawing_much_larger_than_the_lot_is_called_out():
    stated = team_measurement(tv("team.plot_area_m2", 1025, note="Idealista SOLAR0003"), None)
    note = area_summary(3827, stated).note
    assert "3.7 × the plot area entered by Anna (1,025 m²)" in note
    assert "≈ 3,800 m²" in note and "only the lot" in note


def test_drawing_smaller_than_the_lot_is_called_out():
    stated = team_measurement(tv("team.plot_area_m2", 1000), None)
    note = area_summary(700, stated).note
    assert "30% smaller" in note and "the whole lot" in note


# ---------- team values ----------


def test_check_team_value_types():
    assert check_team_value("team.plot_area_m2", 1025) == 1025
    assert check_team_value("team.road_access", "paved") == "paved"
    assert check_team_value("slope_deg", 4.5) == 4.5
    for key, bad in [("team.plot_area_m2", "big"), ("team.plot_area_m2", 0), ("team.plot_area_m2", True),
                     ("team.road_access", "tarmac"), ("team.permitted_use", "  "), ("not_a_field", 1),
                     ("slope_deg", None), ("slope_deg", {"a": 1})]:
        with pytest.raises(ValueError):
            check_team_value(key, bad)


def test_team_value_stands_in_and_keeps_the_locatan_value():
    ms = {"slope_deg": locatan()}
    eff = with_team_values(ms, {"slope_deg": tv("slope_deg", 4.0, note="Surveyor")})
    m = eff["slope_deg"]
    assert (m.provider, m.value, m.status, m.source) == ("team", 4.0, "ok", "Entered by Anna")
    assert m.dataset_vintage == "2026-11-28" and m.confidence is None and m.notes == "Surveyor"
    assert m.replaces is not None and m.replaces.value == 18.2
    assert ms["slope_deg"].provider == "locatan"  # the Locatan data is not overwritten
    assert with_team_values(ms, {})["slope_deg"].value == 18.2  # removing it brings Locatan back


def test_team_only_field_replaces_nothing():
    m = with_team_values({}, {"team.road_access": tv("team.road_access", "paved")})["team.road_access"]
    assert m.replaces is None and m.label == "Road access to the plot"


# ---------- routes ----------


def test_put_and_delete_plot_area(client):  # noqa: F811
    pid = client.post("/api/projects", json={"vertices": corners()}).json()["id"]
    p = client.get(f"/api/projects/{pid}").json()
    assert p["area"]["drawn"]["value"] in (3600, 3700) and p["area"]["note"] is None

    r = client.put(f"/api/projects/{pid}/values/team.plot_area_m2",
                   json={"value": 1025, "author": "Anna", "note": "Idealista listing SOLAR0003"})
    assert r.status_code == 200
    p = r.json()
    assert p["team_values"]["team.plot_area_m2"]["value"] == 1025
    assert p["area"]["stated"]["provider"] == "team" and p["area"]["stated"]["notes"] == "Idealista listing SOLAR0003"
    assert "× the plot area entered by Anna" in p["area"]["note"]

    p = client.delete(f"/api/projects/{pid}/values/team.plot_area_m2").json()
    assert p["area"]["stated"] is None and p["area"]["note"] is None
    assert client.delete(f"/api/projects/{pid}/values/team.plot_area_m2").status_code == 404


def test_put_rejects_bad_values(client):  # noqa: F811
    pid = client.post("/api/projects", json={"vertices": corners()}).json()["id"]
    assert client.put(f"/api/projects/{pid}/values/team.road_access", json={"value": "tarmac", "author": "A"}).status_code == 422
    assert client.put(f"/api/projects/{pid}/values/made_up_key", json={"value": 1, "author": "A"}).status_code == 422
    assert client.put(f"/api/projects/{pid}/values/team.road_access", json={"value": "paved", "author": ""}).status_code == 422


def test_team_value_rebuilds_cards_without_refetch(client, monkeypatch):  # noqa: F811
    pid = client.post("/api/projects", json={"vertices": corners()}).json()["id"]
    body = client.post(f"/api/projects/{pid}/results", json={"ids": ["water", "road"]}).json()
    assert body["results"]["water"]["status"] == "unknown"
    assert body["area"]["drawn"]["value"] > 0

    from app import locatan

    async def no_network(*a, **k):
        raise AssertionError("must not refetch")
    monkeypatch.setattr(locatan, "fetch_points", no_network)

    client.put(f"/api/projects/{pid}/values/team.water_connection", json={"value": "at_the_plot", "author": "Pere"})
    p = client.put(f"/api/projects/{pid}/values/team.sewer_connection", json={"value": "nearby", "author": "Pere"}).json()
    water = p["results"]["water"]
    assert water["status"] == "look"
    assert ("Sewer", "Nearby, not at the plot (entered by Pere)") in [tuple(r) for r in water["rows"]]
    p = client.put(f"/api/projects/{pid}/values/team.road_access", json={"value": "none", "author": "Pere"}).json()
    assert p["results"]["road"]["status"] == "flag"


def test_rules_can_use_team_fields(client):  # noqa: F811
    pid = client.post("/api/projects", json={"vertices": corners()}).json()["id"]
    rule = {"id": "road", "field_key": "team.road_access", "op": "==", "threshold": "paved",
            "kind": "dealbreaker", "label": "Paved access"}
    p = client.put(f"/api/projects/{pid}", json={"rules": [rule]}).json()
    assert p["checks"] == []  # nothing measured or entered yet
    p = client.put(f"/api/projects/{pid}/values/team.road_access", json={"value": "paved", "author": "Jordi"}).json()
    assert p["checks"][0]["result"] == "pass"
    assert p["checks"][0]["measurement"]["provider"] == "team"
    fields = {f["key"]: f for f in client.get("/api/fields").json()}
    assert fields["team.road_access"]["choices"] == ["paved", "unpaved", "none"]
    assert fields["team.plot_area_m2"]["input"] == "number"
