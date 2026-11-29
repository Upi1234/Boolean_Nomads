"""The team's criteria: defaults per building type, overrides, validation, the criteria line on the
cards, the verdict with the team's deal-breakers, and re-running without a Locatan call."""

import math

import pytest

from app import criteria, locatan
from app.characteristics import verdict
from app.criteria import CriteriaError, resolve
from app.models import DEFAULT_DEALBREAKERS, CharacteristicResult, Criteria, Project

from .test_api import client, corners  # noqa: F401  (fixture)
from .test_characteristics import deg, make


# ---------- defaults ----------


def test_defaults_keep_todays_values():
    house = resolve(None, "house")
    assert house["terrain.good_max_pct"] == 12 and house["terrain.flag_above_pct"] == 30
    assert house["terrain.steep_pct"] == 25 and house["flood.near_m"] == 200 and house["protected.near_m"] == 500
    assert house["electricity.good_max_m"] == 2000 and house["road.flag_above_m"] == 15_000
    block = resolve(None, "small-block")
    assert block["terrain.good_max_pct"] == 10 and block["elevation.flag_above_m"] == 25
    assert resolve(None, "agricultural")["road.good_max_m"] == 2000
    # One or two homes are judged as a house.
    assert resolve(None, "single-family").values == house.values == resolve(None, "semi-detached").values
    assert house.dealbreakers == list(DEFAULT_DEALBREAKERS) and not house.changed


def test_defaults_route(client):
    body = client.get("/api/criteria/defaults", params={"intent": "small-block"}).json()
    by_key = {t["key"]: t for t in body["thresholds"]}
    assert by_key["terrain.good_max_pct"]["default"] == 10 and by_key["terrain.good_max_pct"]["unit"] == "%"
    assert by_key["road.flag_above_m"]["default"] == 10_000
    assert set(by_key) == set(criteria.BY_KEY)
    assert body["dealbreakers"] == ["terrain", "flood", "protected"] and body["notDealbreakers"] == ["land"]
    assert client.get("/api/criteria/defaults", params={"intent": "castle"}).status_code == 422


# ---------- overrides and validation ----------


def test_overrides_win_and_are_marked():
    r = resolve(Criteria(thresholds={"terrain.good_max_pct": 3}), "single-family")
    assert r["terrain.good_max_pct"] == 3 and r.changed == {"terrain.good_max_pct"}
    # Setting the default value is not a change.
    assert not resolve(Criteria(thresholds={"terrain.good_max_pct": 12}), "house").changed


@pytest.mark.parametrize("thresholds", [
    {"terrain.nonsense": 3},                                    # unknown key
    {"terrain.good_max_pct": -1},                               # out of range
    {"flood.near_m": 2000},                                     # beyond what the flood map is searched for
    {"terrain.good_max_pct": math.inf},
    {"terrain.good_max_pct": 40},                               # above the default red flag (30)
    {"road.good_max_m": 5000, "road.flag_above_m": 4000},       # red flag stricter than good
])
def test_invalid_criteria_are_refused(thresholds):
    with pytest.raises(CriteriaError):
        resolve(Criteria(thresholds=thresholds), "house")


def test_land_cannot_be_a_dealbreaker():
    with pytest.raises(CriteriaError):
        resolve(Criteria(dealbreakers=["land"]), "house")


def test_a_valid_override_can_turn_invalid_for_another_building_type():
    c = Criteria(thresholds={"terrain.good_max_pct": 28})
    assert resolve(c, "house")["terrain.good_max_pct"] == 28  # house red flag: 30
    with pytest.raises(CriteriaError, match="small block"):
        resolve(c, "small-block")  # small block red flag: 25


def test_merge_null_goes_back_to_the_default():
    c = criteria.merge(Criteria(), {"terrain.good_max_pct": 5, "flood.near_m": 100}, ["flood"], True)
    assert c.thresholds == {"terrain.good_max_pct": 5, "flood.near_m": 100} and c.dealbreakers == ["flood"]
    c = criteria.merge(c, {"terrain.good_max_pct": None}, None, False)
    assert c.thresholds == {"flood.near_m": 100} and c.dealbreakers == ["flood"]  # left out: kept
    c = criteria.merge(c, {}, None, True)
    assert c.dealbreakers is None  # null: the default list


# ---------- the cards judged by the team's values ----------


def test_card_status_follows_the_team_thresholds():
    pts = [{"slope_deg": deg(5)}, {"slope_deg": deg(6)}]
    assert make(pts).status == "good"
    strict = resolve(Criteria(thresholds={"terrain.good_max_pct": 4}), "house")
    r = make(pts, criteria=strict)
    assert r.status == "look"
    assert "4% (changed by the team)" in r.criteria
    very = resolve(Criteria(thresholds={"terrain.good_max_pct": 2, "terrain.flag_above_pct": 5}), "house")
    r = make(pts, criteria=very)
    # Red flag from the team's median threshold, not because most points are steep: the text says so.
    assert r.status == "flag" and "red-flag threshold (5%)" in r.meaning and "Most of" not in r.meaning
    # A lower "steep" line counts more points as steep: most points steep is a red flag.
    steep = resolve(Criteria(thresholds={"terrain.steep_pct": 4}), "house")
    r = make(pts, criteria=steep)
    assert r.status == "flag" and "steeper than 4%" in r.meaning


def test_distance_cards_follow_the_team_thresholds():
    far = {"nearest_substation_distance_m": {"value": 3000, "status": "ok", "unit": "m", "source": "OSM"}}
    assert make([], centroid=far, cid="electricity").status == "look"
    loose = resolve(Criteria(thresholds={"electricity.good_max_m": 5000}), "house")
    assert make([], centroid=far, cid="electricity", criteria=loose).status == "good"


def test_missing_data_stays_unknown_whatever_the_criteria():
    loose = resolve(Criteria(thresholds={"terrain.good_max_pct": 100, "terrain.flag_above_pct": 100}), "house")
    r = make([{"slope_deg": None}], criteria=loose)
    assert r.status == "unknown" and r.criteria  # the criteria line is still shown


def test_criteria_text():
    r = resolve(None, "single-family")
    assert criteria.text("terrain", r) == (
        "Judged for a single-family house: good up to a median slope of 12%; red flag above 30% or when most "
        "sample points are over 25%. A deal-breaker for the team.")
    assert criteria.text("electricity", r) == (
        "Judged for a single-family house: good when the nearest substation is within 2 km; red flag beyond 10 km.")
    r = resolve(Criteria(thresholds={"flood.near_m": 150}, dealbreakers=[]), "small-block")
    assert criteria.text("flood", r).startswith("Judged for a small block of flats:")
    assert "within 150 m (changed by the team)." in criteria.text("flood", r)
    assert "deal-breaker" not in criteria.text("flood", r)
    assert "1.5 km" in criteria.text("electricity", r)
    for cid in ("water", "land", "protected", "road", "elevation"):
        assert "buildable" not in criteria.text(cid, r).lower()


# ---------- verdict with the team's deal-breakers ----------


def card(cid, status):
    return CharacteristicResult(id=cid, status=status, summary="", metric="", metric_caption="", meaning="",
                                rows=[], source_line="")


def test_verdict_with_custom_dealbreakers():
    results = [card("terrain", "good"), card("electricity", "flag"), card("flood", "unknown")]
    assert verdict(results).label == "Not enough data"  # flood is a default deal-breaker without data
    assert verdict(results, ["electricity"]).label == "Deal-breaker failed"
    assert verdict(results, []).label == "Meets criteria with points to look at"
    assert verdict(results, ["terrain"]).label == "Meets criteria with points to look at"


def test_old_projects_keep_their_dealbreakers():
    p = Project(id="x", name="x", polygon={}, area_m2=1, centroid=(0, 0), created_at="t", dealbreakers=["terrain"])
    assert p.criteria.dealbreakers == ["terrain"]
    assert Project(id="x", name="x", polygon={}, area_m2=1, centroid=(0, 0), created_at="t").criteria.dealbreakers is None


# ---------- routes ----------


def test_put_criteria_reruns_without_fetching(client, monkeypatch):
    pid = client.post("/api/projects", json={"vertices": corners()}).json()["id"]
    body = client.post(f"/api/projects/{pid}/results", json={"ids": ["terrain"], "intent": "single-family"}).json()
    assert body["results"]["terrain"]["status"] == "good" and body["verdict"]["level"] == "all_met"
    assert body["results"]["terrain"]["criteria"].startswith("Judged for a single-family house: good up to a median slope of 12%")
    assert body["charts"]["slope"] is not None

    async def no_network(*a, **k):
        raise AssertionError("PUT /criteria must not call Locatan")

    monkeypatch.setattr(locatan, "fetch_points", no_network)
    # The fake slope is 2° (3.5%) at every point.
    r = client.put(f"/api/projects/{pid}/criteria", json={"thresholds": {"terrain.good_max_pct": 3}})
    assert r.status_code == 200
    p = r.json()
    assert p["criteria"] == {"thresholds": {"terrain.good_max_pct": 3.0}, "dealbreakers": None}
    assert p["results"]["terrain"]["status"] == "look" and p["results_verdict"]["level"] == "look_at"
    assert "3% (changed by the team)" in p["results"]["terrain"]["criteria"]
    assert p["charts"]["slope"] is not None

    p = client.put(f"/api/projects/{pid}/criteria", json={"thresholds": {"terrain.flag_above_pct": 3}}).json()
    assert p["results"]["terrain"]["status"] == "flag" and p["results_verdict"]["level"] == "dealbreaker_failed"
    p = client.put(f"/api/projects/{pid}/criteria", json={"dealbreakers": []}).json()
    assert p["results_verdict"]["level"] == "look_at" and p["dealbreakers"] == []

    # null: back to the defaults.
    p = client.put(f"/api/projects/{pid}/criteria",
                   json={"thresholds": {"terrain.good_max_pct": None, "terrain.flag_above_pct": None},
                         "dealbreakers": None}).json()
    assert p["criteria"] == {"thresholds": {}, "dealbreakers": None}
    assert p["results"]["terrain"]["status"] == "good" and p["dealbreakers"] == ["terrain", "flood", "protected"]
    assert client.get(f"/api/projects/{pid}").json()["criteria"] == {"thresholds": {}, "dealbreakers": None}


def test_put_criteria_refuses_bad_values_and_saves_nothing(client):
    pid = client.post("/api/projects", json={"vertices": corners()}).json()["id"]
    url = f"/api/projects/{pid}/criteria"
    assert client.put(url, json={"thresholds": {"terrain.good_max_pct": 5}}).status_code == 200
    for bad in ({"thresholds": {"terrain.good_max_pct": True}}, {"thresholds": {"terrain.good_max_pct": "5"}},
                {"thresholds": {"x.y": 5}}, {"thresholds": {"x.y": None}}, {"thresholds": {"terrain.good_max_pct": 31}},
                {"dealbreakers": ["land"]}, {"dealbreakers": ["zoning"]}, {"intent": "castle"}):
        r = client.put(url, json=bad)
        assert r.status_code == 422, bad
    assert client.get(f"/api/projects/{pid}").json()["criteria"]["thresholds"] == {"terrain.good_max_pct": 5.0}
    assert client.put("/api/projects/nope/criteria", json={}).status_code == 404


def test_put_criteria_with_intent_judges_for_that_building(client):
    pid = client.post("/api/projects", json={"vertices": corners()}).json()["id"]
    p = client.put(f"/api/projects/{pid}/criteria", json={"intent": "small-block"}).json()
    assert p["intent"] == "small-block"
    # 28% is fine under the house's 30% red flag but not under the small block's 25%.
    assert client.put(f"/api/projects/{pid}/criteria", json={"thresholds": {"terrain.good_max_pct": 28}}).status_code == 422
    p = client.put(f"/api/projects/{pid}/criteria", json={"thresholds": {"terrain.good_max_pct": 28}, "intent": "house"})
    assert p.status_code == 200


def test_results_use_the_project_criteria(client, monkeypatch):
    pid = client.post("/api/projects", json={"vertices": corners()}).json()["id"]
    client.put(f"/api/projects/{pid}/criteria", json={"thresholds": {"terrain.good_max_pct": 3, "terrain.flag_above_pct": 28}})
    body = client.post(f"/api/projects/{pid}/results", json={"ids": ["terrain"], "intent": "house"}).json()
    assert body["results"]["terrain"]["status"] == "look"
    # The optional deal-breakers of the request still work, and become the team's list.
    body = client.post(f"/api/projects/{pid}/results", json={"ids": ["terrain", "flood"], "dealbreakers": ["terrain"]}).json()
    assert body["dealbreakers"] == ["terrain"] and body["verdict"]["level"] == "look_at"
    assert client.get(f"/api/projects/{pid}").json()["criteria"]["dealbreakers"] == ["terrain"]

    # 28% is above the small block's red flag (25%): refused before any Locatan call.
    async def no_network(*a, **k):
        raise AssertionError("must not fetch")

    monkeypatch.setattr(locatan, "fetch_points", no_network)
    client.put(f"/api/projects/{pid}/criteria", json={"thresholds": {"terrain.good_max_pct": 28, "terrain.flag_above_pct": None}})
    r = client.post(f"/api/projects/{pid}/results", json={"ids": ["terrain"], "intent": "small-block"})
    assert r.status_code == 422 and "red flag" in r.json()["detail"].lower()
    assert client.post(f"/api/projects/{pid}/results", json={"ids": ["terrain"], "dealbreakers": ["land"]}).status_code == 422
