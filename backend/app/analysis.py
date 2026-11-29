"""Analyse a project: sample the plot, fetch Locatan, build measurements, checks and characteristic results.

Fetching is slow (seconds) and done on a copy of the project; the results are then merged into the
latest saved project in one quick step (store.update_project), so nothing entered meanwhile is lost.
"""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone

import httpx

from . import characteristics, criteria, locatan, rules
from .fields import CENTROID_KEYS, SAMPLE_KEYS, SLOW_KEYS, chunks
from .measure import aggregate, area_summary, from_raw, with_team_values
from .models import CharacteristicResult, Measurement, Project, ResultsResponse, Sample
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


# ---------- Fetch (slow, on a copy) and merge (fast, on the latest saved project) ----------


async def fetch_all(p: Project) -> None:
    """Every report field: the sample points, the centroid fields and the slow group."""
    async with httpx.AsyncClient() as client:
        await asyncio.gather(
            _fetch_samples(client, p),
            _fetch_centroid(client, p, CENTROID_KEYS),
            _fetch_centroid(client, p, SLOW_KEYS, timeout=locatan.SLOW_TIMEOUT_S),
        )


async def fetch_needs(p: Project, cids: list[str]) -> None:
    """Only what these cards need and is not measured yet. Sample points and centre point are asked
    at the same time (Locatan answers are cached per point)."""
    needs = {n for cid in cids for n in characteristics.INFO[cid].needs}
    jobs = []
    async with httpx.AsyncClient() as client:
        if "samples" in needs and (not p.samples or not _have(p, SAMPLE_KEYS)):
            jobs.append(_fetch_samples(client, p))
        if "centroid" in needs and not _have(p, characteristics.CARD_CENTROID_KEYS):
            jobs.append(_fetch_centroid(client, p, characteristics.CARD_CENTROID_KEYS))
        await asyncio.gather(*jobs)


def merge_fetched(dst: Project, src: Project) -> None:
    """Copy what a fetch on `src` (a copy) brought into `dst` (the latest saved project).
    Only Locatan data: team values, rules, names and notes in `dst` are left as they are."""
    dst.measurements.update(src.measurements)
    if src.samples:
        dst.samples, dst.sample_spacing_m = src.samples, src.sample_spacing_m
    if not dst.jurisdictions:
        dst.jurisdictions = src.jurisdictions


_GROUPS = {"samples": ("the sample points", SAMPLE_KEYS), "centroid": ("the centre point", characteristics.CARD_CENTROID_KEYS)}


def fetch_error(p: Project, cids: list[str]) -> str | None:
    """A message when Locatan gave nothing at all for a group these cards need (timeout, rate limit),
    so "No data" is read as "try again" rather than "no data exists"."""
    needs = {n for cid in cids for n in characteristics.INFO[cid].needs}
    msgs = []
    for need in ("samples", "centroid"):
        if need not in needs:
            continue
        where, keys = _GROUPS[need]
        ms = [p.measurements.get(k) for k in keys]
        if ms and all(m is not None and m.status == "failed" for m in ms):
            why = next((m.notes for m in ms if m and m.notes), None)
            msgs.append(f"Locatan did not answer for {where}{f' ({why})' if why else ''}.")
    return " ".join(msgs) + " Run the analysis again in a minute." if msgs else None


# ---------- Build (pure, fast) ----------


def effective(p: Project) -> dict[str, Measurement]:
    """Locatan measurements with the team values standing in for their keys."""
    return with_team_values(p.measurements, p.team_values)


def judged_by(p: Project, intent: str) -> criteria.Resolved:
    """The project's criteria for `intent`; also keeps Project.dealbreakers (the list in use) in step.
    Raises criteria.CriteriaError when the team's values contradict this building type's defaults."""
    used = criteria.resolve(p.criteria, intent)
    p.dealbreakers = list(used.dealbreakers)  # type: ignore[assignment]
    return used


def _build(p: Project, cid: str, used: criteria.Resolved) -> CharacteristicResult:
    return characteristics.build(
        cid, polygon=p.polygon, centroid=p.centroid, samples=p.samples, spacing_m=p.sample_spacing_m or 0,
        measurements=effective(p), intent=used.intent, criteria=used,
    )


def build_one(p: Project, cid: str, intent: str) -> CharacteristicResult:
    used = judged_by(p, intent)
    p.intent = intent  # type: ignore[assignment]
    result = _build(p, cid, used)
    p.results[cid] = result
    p.results_verdict = characteristics.verdict(list(p.results.values()), p.dealbreakers)
    p.analysis_error = fetch_error(p, [cid])
    p.analysed_at = now_iso()
    return result


def build_selection(p: Project, cids: list[str], intent: str, dealbreakers: list[str] | None = None) -> ResultsResponse:
    """Results and verdict cover exactly `cids`: a card left out this time is dropped, so the
    verdict never counts stale cards."""
    cids = list(dict.fromkeys(cids))
    if dealbreakers is not None:  # the request's list becomes the team's deal-breakers
        p.criteria = criteria.merge(p.criteria, {}, dealbreakers, set_dealbreakers=True)
    used = judged_by(p, intent)
    p.intent = intent  # type: ignore[assignment]
    p.results = {cid: _build(p, cid, used) for cid in cids}
    p.results_verdict = characteristics.verdict(list(p.results.values()), p.dealbreakers)
    p.charts = characteristics.build_charts(cids, p.samples, effective(p))
    p.analysis_error = fetch_error(p, cids)
    p.analysed_at = now_iso()
    refresh_area(p)
    return ResultsResponse(results=p.results, verdict=p.results_verdict, dealbreakers=p.dealbreakers,
                           area=p.area, charts=p.charts, error=p.analysis_error)


def finish_analyse(p: Project) -> Project:
    """After fetch_all: the team's criteria (if any), cards and area. No preset is added by itself."""
    recheck(p)
    n_ok = sum(m.status == "ok" for m in p.measurements.values())
    p.analysis_error = None if n_ok else "Locatan returned no data for the drawn area."
    p.analysed_at = now_iso()
    return p


# ---------- One-object helpers (scripts and tests; the routes fetch on a copy and merge) ----------


async def analyse(p: Project) -> Project:
    await fetch_all(p)
    return finish_analyse(p)


async def analyse_characteristic(p: Project, cid: str, intent: str) -> CharacteristicResult:
    await fetch_needs(p, [cid])
    return build_one(p, cid, intent)


async def analyse_selection(p: Project, cids: list[str], intent: str,
                            dealbreakers: list[str] | None = None) -> ResultsResponse:
    await fetch_needs(p, list(dict.fromkeys(cids)))
    return build_selection(p, cids, intent, dealbreakers)


# ---------- Re-derive after edits ----------


def refresh_area(p: Project) -> Project:
    """The area block the report shows: the drawn outline (rounded) and the plot area the team stated."""
    ms = effective(p)
    p.area = area_summary(p.area_m2, ms.get("team.plot_area_m2"))
    return p


def recheck(p: Project) -> Project:
    """Re-run checks, cards and the area block on the stored data, without refetching Locatan.
    Called after every change to rules or team values."""
    ms = effective(p)
    p.checks = rules.evaluate(p.rules, ms) if p.rules and (p.measurements or p.team_values) else []
    p.verdict = rules.verdict(p.checks) if p.checks else None
    if p.results:  # cards already shown: rebuild them with the same intent, so a team value shows at once
        used = judged_by(p, p.intent)
        p.results = {cid: _build(p, cid, used) for cid in p.results}
        p.results_verdict = characteristics.verdict(list(p.results.values()), p.dealbreakers)
        p.charts = characteristics.build_charts(list(p.results), p.samples, ms)
    return refresh_area(p)
