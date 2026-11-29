"""FastAPI app: routes and (when built) the frontend static files.

Every write goes through store.update_project (read latest, change, save as one step). Slow Locatan
fetches run first on a copy and are merged in at the end, so two people never overwrite each other.
"""

from __future__ import annotations

import secrets
from pathlib import Path
from typing import Callable, TypeVar

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import analysis, characteristics, config, criteria, locatan, rules, store
from .fields import BY_KEY, TEAM_FIELDS
from .measure import check_team_unit, check_team_value
from .models import (
    DEFAULT_DEALBREAKERS,
    CharacteristicRequest,
    CharacteristicResult,
    CriteriaUpdate,
    Intent,
    Project,
    ProjectCreate,
    ProjectUpdate,
    ResultsRequest,
    ResultsResponse,
    TeamValue,
    TeamValueIn,
)
from .sampling import PolygonError, sample

app = FastAPI(title="SiteScout")
# Vite dev server (npm run dev) calling :8000 directly, until it proxies /api. Same origin in production.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

T = TypeVar("T")


@app.exception_handler(criteria.CriteriaError)
def _criteria_error(_: Request, e: criteria.CriteriaError) -> JSONResponse:
    """The team's criteria cannot be used as given: a 422 that says why. Nothing was saved."""
    return JSONResponse(status_code=422, content={"detail": str(e)})


def _get(pid: str) -> Project:
    p = store.get_project(pid)
    if p is None:
        raise HTTPException(404, "Project not found")
    if p.area is None:  # projects saved before the area block existed
        analysis.refresh_area(p)
    return p


def _update(pid: str, change: Callable[[Project], T]) -> tuple[Project, T]:
    out = store.update_project(pid, change)
    if out is None:
        raise HTTPException(404, "Project not found")
    return out


@app.get("/api/health")
def health() -> dict:
    return {"ok": True, "demo_mode": config.DEMO_MODE, "locatan_key": bool(config.LOCATAN_API_KEY)}


@app.post("/api/projects")
def create_project(body: ProjectCreate) -> Project:
    try:
        s = sample(body.polygon)
    except PolygonError as e:
        raise HTTPException(422, str(e)) from e
    geometry = body.polygon.get("geometry", body.polygon) if body.polygon.get("type") == "Feature" else body.polygon
    p = Project(
        id=secrets.token_urlsafe(6),
        name=body.name.strip(),
        polygon=geometry,
        area_m2=s.area_m2,
        centroid=s.centroid,
        created_at=analysis.now_iso(),
    )  # no criteria until the team sets some (PUT rules or preset)
    analysis.refresh_area(p)
    store.save_project(p)
    return p


@app.get("/api/projects/{pid}")
def get_project(pid: str) -> Project:
    return _get(pid)


@app.put("/api/projects/{pid}")
def update_project(pid: str, body: ProjectUpdate) -> Project:
    if body.preset is not None and body.preset not in rules.PRESETS:
        raise HTTPException(422, f"Unknown preset {body.preset}")
    if body.rules is not None:
        allowed = set(rules.rule_fields())
        unknown = [r.field_key for r in body.rules if r.field_key not in allowed]
        if unknown:
            raise HTTPException(422, f"Unknown field keys: {', '.join(unknown)}")

    def change(p: Project) -> None:
        if body.name is not None:
            p.name = body.name.strip()
        if body.preset is not None:
            p.preset = body.preset
            p.rules = rules.preset_rules(body.preset)
        if body.rules is not None:
            p.rules = body.rules
        if body.team_sections is not None:
            p.team_sections = body.team_sections
        analysis.recheck(p)

    return _update(pid, change)[0]


@app.put("/api/projects/{pid}/values/{key}")
def put_team_value(pid: str, key: str, body: TeamValueIn) -> Project:
    """A team member fills or corrects a field. Stored apart from Locatan's; re-runs checks and cards, no refetch."""
    try:
        value = check_team_value(key, body.value)
    except ValueError as e:
        raise HTTPException(422, str(e)) from e

    def change(p: Project) -> None:
        locatan_m = p.measurements.get(key)
        try:
            v, unit = check_team_unit(key, value, body.unit, locatan_m.unit if locatan_m else None)
        except ValueError as e:
            raise HTTPException(422, str(e)) from e
        p.team_values[key] = TeamValue(key=key, value=v, unit=unit, author=body.author.strip(),
                                       note=(body.note or "").strip() or None, entered_at=analysis.now_iso())
        analysis.recheck(p)

    return _update(pid, change)[0]


@app.delete("/api/projects/{pid}/values/{key}")
def delete_team_value(pid: str, key: str) -> Project:
    """Removes the team value: the Locatan value (or "no data") is back."""
    def change(p: Project) -> None:
        if key not in p.team_values:
            raise HTTPException(404, f"No team value for {key}")
        del p.team_values[key]
        analysis.recheck(p)

    return _update(pid, change)[0]


@app.post("/api/projects/{pid}/analyse")
async def analyse_project(pid: str) -> Project:
    """The full report fetch (all fields). Fetches on a copy, then merges into the latest project."""
    snap = _get(pid)
    error = None
    try:
        await analysis.fetch_all(snap)
    except locatan.LocatanError as e:
        error = str(e)

    def change(p: Project) -> None:
        analysis.merge_fetched(p, snap)
        analysis.finish_analyse(p)
        if error:
            p.analysis_error = error

    return _update(pid, change)[0]


@app.get("/api/characteristics")
def list_characteristics() -> list[dict]:
    """What the configure step can offer, with the real source of each."""
    # Same keys as frontend/src/data/analysis.ts `Characteristic` (bar the skeleton widths, which are UI only).
    return [
        {"id": c.id, "title": c.title, "description": c.description, "source": c.source,
         "defaultSelected": c.default_selected, "analysingHint": c.analysing_hint, "needs": list(c.needs),
         "defaultDealbreaker": c.id in DEFAULT_DEALBREAKERS, "canBeDealbreaker": c.id not in criteria.NOT_DEALBREAKERS}
        for c in characteristics.CHARACTERISTICS
    ]


@app.get("/api/criteria/defaults")
def criteria_defaults(intent: Intent = "house") -> dict:
    """Every threshold with its default for this building type, and the default deal-breakers.
    The team's own starting point, not planning or legal rules."""
    return criteria.defaults(intent)


@app.put("/api/projects/{pid}/criteria")
def put_criteria(pid: str, body: CriteriaUpdate) -> Project:
    """The team changes its criteria (partial; null = back to the default). Re-runs the cards, the
    verdict and the charts on the stored data: no Locatan call."""
    set_db = "dealbreakers" in body.model_fields_set

    def change(p: Project) -> None:
        p.criteria = criteria.merge(p.criteria, body.thresholds, body.dealbreakers, set_db)
        if body.intent is not None:
            p.intent = body.intent
        analysis.judged_by(p, p.intent)  # raises (nothing saved) when the values contradict each other
        analysis.recheck(p)

    return _update(pid, change)[0]


@app.post("/api/projects/{pid}/results")
async def analyse_results(pid: str, body: ResultsRequest) -> ResultsResponse:
    """All selected result cards and their verdict in one call (Generate report)."""
    ids = list(dict.fromkeys(body.ids))
    snap = _get(pid)
    # Check the team's criteria for this building type before any Locatan call.
    criteria.check_dealbreakers(body.dealbreakers)
    criteria.resolve(snap.criteria, body.intent)
    try:
        await analysis.fetch_needs(snap, ids)
    except locatan.LocatanError as e:
        raise HTTPException(502, str(e)) from e

    def change(p: Project) -> ResultsResponse:
        analysis.merge_fetched(p, snap)
        return analysis.build_selection(p, ids, body.intent, body.dealbreakers)

    return _update(pid, change)[1]


@app.post("/api/projects/{pid}/characteristics/{cid}")
async def analyse_characteristic(pid: str, cid: str, body: CharacteristicRequest | None = None) -> CharacteristicResult:
    """One result card of the analysis flow. Safe to call in parallel: each merges its own card."""
    if cid not in characteristics.INFO:
        raise HTTPException(404, f"Unknown characteristic {cid}")
    intent = (body or CharacteristicRequest()).intent
    snap = _get(pid)
    try:
        await analysis.fetch_needs(snap, [cid])
    except locatan.LocatanError as e:
        raise HTTPException(502, str(e)) from e

    def change(p: Project) -> CharacteristicResult:
        analysis.merge_fetched(p, snap)
        return analysis.build_one(p, cid, intent)

    return _update(pid, change)[1]


@app.get("/api/presets")
def presets() -> list[dict]:
    return [{"id": k, "label": v["label"], "rules": v["rules"]} for k, v in rules.PRESETS.items()]


@app.get("/api/fields")
def fields() -> list[dict]:
    allowed = set(rules.rule_fields())
    locatan_fields = [
        {"key": f.key, "label": f.label, "section": f.section, "grain": f.grain, "provider": "locatan"}
        for f in BY_KEY.values()
        if f.key in allowed
    ]
    # Fields only the team can fill, with the input the "Add value" control needs.
    team_fields = [
        {"key": f.key, "label": f.label, "section": f.section, "grain": "plot", "provider": "team",
         "input": f.input, "unit": f.unit, "choices": list(f.choices)}
        for f in TEAM_FIELDS
    ]
    return locatan_fields + team_fields


# ---------- Built frontend (production / Docker) ----------


def static_file(dist: Path, path: str) -> Path:
    """The file under `dist` for a URL path, or index.html (hash routes, unknown paths).
    Never a file outside `dist`: "/..%2F..%2Fbackend%2F.env" must not serve the keys."""
    root = dist.resolve()
    if path:
        f = (root / path).resolve()
        if f.is_relative_to(root) and f.is_file():
            return f
    return root / "index.html"


_dist = config.BACKEND_DIR.parent / "frontend" / "dist"
if _dist.exists():
    app.mount("/assets", StaticFiles(directory=_dist / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str) -> FileResponse:
        if path.startswith("api/"):  # an unknown API route is a 404, not the app's HTML
            raise HTTPException(404, "Not found")
        return FileResponse(static_file(_dist, path))
