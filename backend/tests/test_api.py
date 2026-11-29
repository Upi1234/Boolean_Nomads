"""Routes the frontend analysis flow uses, with Locatan replaced by a canned answer (no network)."""

import math

import pytest
from fastapi.testclient import TestClient

from app import locatan, store
from app.main import app


def corners(lng=0.62, lat=41.61, side=60):
    d_lat = side / 111_320
    d_lng = side / (111_320 * math.cos(math.radians(lat)))
    return [[lng, lat], [lng + d_lng, lat], [lng + d_lng, lat + d_lat], [lng, lat + d_lat]]


@pytest.fixture
def client(tmp_path, monkeypatch):
    store.reset(tmp_path / "test.db")

    async def fake_fetch(client, points, fields, timeout=locatan.TIMEOUT_S):
        def raw(k):
            if k == "slope_deg":
                return {"value": 2.0, "status": "ok", "unit": "deg", "source": "ICGC (MDT)", "dataset_vintage": "2024"}
            return {"value": None, "status": "absent"}
        return [({k: raw(k) for k in fields}, None) for _ in points]

    monkeypatch.setattr(locatan, "fetch_points", fake_fetch)
    return TestClient(app)


def test_create_from_frontend_vertices(client):
    r = client.post("/api/projects", json={"vertices": corners()})
    assert r.status_code == 200
    p = r.json()
    assert p["name"] == "Untitled plot"
    ring = p["polygon"]["coordinates"][0]
    assert ring[0] == ring[-1] and len(ring) == 5
    assert 3000 < p["area_m2"] < 4200


def test_create_needs_a_shape(client):
    assert client.post("/api/projects", json={"vertices": corners()[:2]}).status_code == 422
    assert client.post("/api/projects", json={"name": "x"}).status_code == 422


def test_characteristics_match_frontend_keys(client):
    cs = {c["id"]: c for c in client.get("/api/characteristics").json()}
    assert cs["terrain"]["defaultSelected"] is True and cs["terrain"]["analysingHint"]
    assert cs["protected"]["defaultSelected"] is False
    # Without team values these always come back No data, so they start unticked.
    assert cs["water"]["defaultSelected"] is False and cs["land"]["defaultSelected"] is False
    # It measures main roads only, never the street at the plot edge: the title says so.
    assert cs["road"]["title"] == "Main road access"


def test_results_cover_exactly_the_selection(client):
    pid = client.post("/api/projects", json={"vertices": corners()}).json()["id"]
    r = client.post(f"/api/projects/{pid}/results", json={"ids": ["terrain", "water", "flood"], "intent": "house"})
    assert r.status_code == 200
    body = r.json()
    assert list(body["results"]) == ["terrain", "water", "flood"]
    assert body["results"]["terrain"]["status"] == "good"
    assert "metricCaption" in body["results"]["terrain"]  # camelCase, as analysis.ts reads it
    assert body["results"]["water"]["status"] == "unknown"  # never guessed
    # Flood has no data here and is a default deal-breaker: never read as a pass.
    assert body["verdict"]["level"] == "not_enough_data"
    assert body["dealbreakers"] == ["terrain", "flood", "protected"]
    body = client.post(f"/api/projects/{pid}/results",
                       json={"ids": ["terrain", "water", "flood"], "dealbreakers": ["terrain"]}).json()
    assert body["verdict"]["level"] == "look_at" and body["dealbreakers"] == ["terrain"]

    # A smaller second run drops the card left out, so the verdict never counts it.
    body = client.post(f"/api/projects/{pid}/results", json={"ids": ["terrain"]}).json()
    assert list(body["results"]) == ["terrain"]
    assert body["verdict"]["level"] == "all_met"
    assert list(client.get(f"/api/projects/{pid}").json()["results"]) == ["terrain"]


def test_results_reject_unknown_ids(client):
    pid = client.post("/api/projects", json={"vertices": corners()}).json()["id"]
    assert client.post(f"/api/projects/{pid}/results", json={"ids": ["zoning"]}).status_code == 422
    assert client.post(f"/api/projects/{pid}/results", json={"ids": []}).status_code == 422
