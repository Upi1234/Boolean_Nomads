"""The ONLY module that talks to Locatan (REST). Free endpoints only: /v1/fetch and /v1/fetch/batch.

Every response is cached in SQLite per (rounded lat/lng, field set). With DEMO_MODE=1 nothing
goes to the network: answers come from fixtures/locatan_cache.json (see `export_fixtures`).
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import math
from typing import Any

import httpx

from . import config, store
from .fields import MAX_LOCATIONS_PER_BATCH

TIMEOUT_S = 75.0  # SoilGrids alone can take 90 s upstream; the slow group gets SLOW_TIMEOUT_S
SLOW_TIMEOUT_S = 30.0
FIXTURES_FILE = config.FIXTURES_DIR / "locatan_cache.json"

Point = tuple[float, float]  # (lng, lat)
FieldResults = dict[str, dict[str, Any]]  # field key -> raw Locatan field result


class LocatanError(RuntimeError):
    pass


def cache_key(lng: float, lat: float, fields: list[str]) -> str:
    digest = hashlib.sha1(",".join(sorted(fields)).encode()).hexdigest()[:12]
    return f"{lat:.5f},{lng:.5f}:{digest}"


def _failed(fields: list[str], message: str) -> FieldResults:
    return {k: {"value": None, "status": "failed", "notes": message} for k in fields}


def _complete(result: FieldResults) -> bool:
    return all(r.get("status") != "failed" for r in result.values())


_fixtures: dict[str, Any] | None = None


def _fixture(key: str) -> dict[str, Any] | None:
    global _fixtures
    if _fixtures is None:
        _fixtures = json.loads(FIXTURES_FILE.read_text(encoding="utf-8")) if FIXTURES_FILE.exists() else {}
    return _fixtures.get(key)


# DEMO_MODE only: a plot redrawn by hand never hits the saved points exactly, so the nearest saved
# answer for the same field set within this distance is used, and every field says where it is from.
DEMO_SNAP_M = 50.0


def _fixture_near(lng: float, lat: float, fields: list[str]) -> dict[str, Any] | None:
    exact = _fixture(cache_key(lng, lat, fields))
    if exact is not None or _fixtures is None:
        return exact
    digest = cache_key(lng, lat, fields).split(":")[1]
    m_lng = 111_320 * math.cos(math.radians(lat))
    best, best_d = None, DEMO_SNAP_M
    for key, hit in _fixtures.items():
        where, _, d = key.partition(":")
        if d != digest:
            continue
        k_lat, k_lng = (float(x) for x in where.split(","))
        dist = math.hypot((k_lng - lng) * m_lng, (k_lat - lat) * 111_320)
        if dist <= best_d:
            best, best_d = hit, dist
    if best is None:
        return None
    note = f"Demo mode: saved answer from a point {best_d:.0f} m away"
    fields_out = {k: {**v, "notes": f"{v['notes'].rstrip('. ')}. {note}" if v.get("notes") else note}
                  for k, v in best["fields"].items()}
    return {"fields": fields_out, "resolved_location": best.get("resolved_location")}


async def _post(client: httpx.AsyncClient, path: str, body: dict[str, Any], timeout: float) -> dict[str, Any]:
    if not config.LOCATAN_API_KEY:
        raise LocatanError("LOCATAN_API_KEY is not set in backend/.env")
    try:
        r = await client.post(
            config.LOCATAN_BASE_URL + path,
            json=body,
            headers={"Authorization": f"Bearer {config.LOCATAN_API_KEY}"},
            timeout=timeout,
        )
    except httpx.TimeoutException as e:
        raise LocatanError(f"Locatan did not answer within {timeout:.0f} s") from e
    except httpx.HTTPError as e:
        raise LocatanError(f"Could not reach Locatan: {e}") from e
    if r.status_code == 429:
        raise LocatanError("Locatan rate limit reached; retry in a minute")
    if r.status_code >= 400:
        try:
            msg = r.json().get("error", {}).get("message") or r.text
        except ValueError:
            msg = r.text
        raise LocatanError(f"Locatan answered {r.status_code}: {msg[:300]}")
    try:
        data = r.json()
    except ValueError as e:
        raise LocatanError("Locatan sent an answer that is not valid JSON") from e
    if not isinstance(data, dict):
        raise LocatanError("Locatan sent an answer in an unexpected shape")
    return data


async def fetch_points(
    client: httpx.AsyncClient, points: list[Point], fields: list[str], timeout: float = TIMEOUT_S
) -> list[tuple[FieldResults, dict[str, Any] | None]]:
    """Fetch the same fields at several points. Returns (field results, resolved_location) per point.

    Never raises for a field-level problem: a failed call marks its fields `failed`.
    Raises LocatanError only for a missing key, so the caller can say so plainly.
    """
    out: list[tuple[FieldResults, dict[str, Any] | None] | None] = [None] * len(points)
    todo: list[int] = []
    for i, (lng, lat) in enumerate(points):
        key = cache_key(lng, lat, fields)
        hit = _fixture_near(lng, lat, fields) if config.DEMO_MODE else store.cache_get(key)
        if hit is not None:
            out[i] = (hit["fields"], hit.get("resolved_location"))
        elif config.DEMO_MODE:
            out[i] = (_failed(fields, "Demo mode: no saved answer for this point"), None)
        else:
            todo.append(i)

    for start in range(0, len(todo), MAX_LOCATIONS_PER_BATCH):
        idx = todo[start : start + MAX_LOCATIONS_PER_BATCH]
        try:
            if len(idx) == 1:
                lng, lat = points[idx[0]]
                resp = await _post(client, "/v1/fetch", {"lat": lat, "lng": lng, "fields": fields}, timeout)
                results = [resp]
            else:
                body = {"locations": [{"lat": points[i][1], "lng": points[i][0]} for i in idx], "fields": fields}
                resp = await _post(client, "/v1/fetch/batch", body, timeout)
                by_index = {r.get("index"): r for r in resp.get("results") or [] if isinstance(r, dict)}
                results = []
                for j in range(len(idx)):
                    r = by_index.get(j)
                    results.append(r["result"] if r and r.get("ok") else None)
        except LocatanError as e:
            if "LOCATAN_API_KEY" in str(e):
                raise
            for i in idx:
                out[i] = (_failed(fields, str(e)), None)
            continue

        for i, res in zip(idx, results):
            if res is None:
                out[i] = (_failed(fields, "Locatan returned no result for this point"), None)
                continue
            got: FieldResults = res.get("fields", {})
            for k in fields:  # a field missing from the answer counts as failed
                got.setdefault(k, {"value": None, "status": "failed", "notes": "Not in the Locatan answer"})
            loc = res.get("resolved_location")
            lng, lat = points[i]
            store.cache_put(cache_key(lng, lat, fields), {"fields": got, "resolved_location": loc}, _complete(got))
            out[i] = (got, loc)
    return [o for o in out if o is not None]


_semaphore = asyncio.Semaphore(2)  # Locatan answers bursts with "rate or concurrency limit reached"


async def limited(coro):
    async with _semaphore:
        return await coro


def export_fixtures() -> int:
    """Write the whole cache to fixtures/locatan_cache.json, for DEMO_MODE. Returns the entry count."""
    data = store.cache_all()
    config.FIXTURES_DIR.mkdir(parents=True, exist_ok=True)
    FIXTURES_FILE.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    return len(data)


if __name__ == "__main__":
    print(f"Exported {export_fixtures()} cached responses to {FIXTURES_FILE}")
