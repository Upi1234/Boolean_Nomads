"""Analyse a project: sample the plot, fetch Locatan, build measurements, checks and characteristic results."""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone

import httpx

from . import characteristics, locatan, rules
from .fields import CENTROID_KEYS, SAMPLE_KEYS, SLOW_KEYS, chunks
from .measure import aggregate, from_raw
from .models import CharacteristicResult, Project, Sample
from .sampling import sample


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


async def _fetch_samples(client: httpx.AsyncClient, p: Project) -> None:
    s = sample(p.polygon)
    res = await locatan.limited(locatan.fetch_points(client, s.points, SAMPLE_KEYS))
    for key in SAMPLE_KEYS:
        p.measurements[key] = aggregate(key, [fields.get(key) for fields, _ in res])
    p.samples = [
        Sample(lat=lat, lng=lng, values={
            k: (f.get(k) or {}).get("value") if (f.get(k) or {}).get("status") == "ok" else None
            for k in SAMPLE_KEYS
        })
        for (lng, lat), (f, _) in zip(s.points, res)
    ]
    p.sample_spacing_m, p.area_m2, p.centroid = s.spacing_m, s.area_m2, s.centroid
    if not p.jurisdictions:
        p.jurisdictions = next(((loc or {}).get("jurisdictions") or [] for _, loc in res if loc), [])


async def _fetch_centroid(client: httpx.AsyncClient, p: Project, keys: list[str], timeout: float = locatan.TIMEOUT_S) -> None:
    res = await asyncio.gather(*[
        locatan.limited(locatan.fetch_points(client, [p.centroid], c, timeout=timeout)) for c in chunks(keys)
    ])
    for r in res:
        fields, loc = r[0]
        for key, raw in fields.items():
            p.measurements[key] = from_raw(key, raw)
        if loc and not p.jurisdictions:
            p.jurisdictions = loc.get("jurisdictions") or []


def _have(p: Project, keys: list[str]) -> bool:
    """Already measured, and not a failure worth retrying."""
    return all(k in p.measurements and p.measurements[k].status != "failed" for k in keys)


async def analyse(p: Project) -> Project:
    """Everything: all report fields, then the criteria checks."""
    async with httpx.AsyncClient() as client:
        await _fetch_samples(client, p)
        await asyncio.gather(
            _fetch_centroid(client, p, CENTROID_KEYS),
            _fetch_centroid(client, p, SLOW_KEYS, timeout=locatan.SLOW_TIMEOUT_S),
        )
    if not p.rules:
        p.rules = rules.preset_rules(p.preset)
    recheck(p)
    n_ok = sum(m.status == "ok" for m in p.measurements.values())
    p.analysis_error = None if n_ok else "Locatan returned no data for this plot."
    p.analysed_at = now_iso()
    return p


async def analyse_characteristic(p: Project, cid: str, intent: str) -> CharacteristicResult:
    """One card of the analysis flow. Fetches only what this characteristic needs (cached per point)."""
    info = characteristics.INFO[cid]
    async with httpx.AsyncClient() as client:
        if "samples" in info.needs and (not p.samples or not _have(p, SAMPLE_KEYS)):
            await _fetch_samples(client, p)
        if "centroid" in info.needs and not _have(p, CENTROID_KEYS):
            await _fetch_centroid(client, p, CENTROID_KEYS)
    p.intent = intent  # type: ignore[assignment]
    result = characteristics.build(
        cid, polygon=p.polygon, centroid=p.centroid, samples=p.samples, spacing_m=p.sample_spacing_m or 0,
        measurements=p.measurements, intent=intent,
    )
    p.results[cid] = result
    p.results_verdict = characteristics.verdict(list(p.results.values()))
    p.analysed_at = now_iso()
    return result


def recheck(p: Project) -> Project:
    """Re-run the criteria on the stored measurements, without refetching Locatan."""
    p.checks = rules.evaluate(p.rules, p.measurements) if p.measurements else []
    p.verdict = rules.verdict(p.checks) if p.checks else None
    return p
