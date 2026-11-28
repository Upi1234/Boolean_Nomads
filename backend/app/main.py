"""FastAPI app: routes and (when built) the frontend static files."""

from __future__ import annotations

import secrets

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import analysis, characteristics, config, locatan, rules, store
from .fields import BY_KEY, TEAM_FIELDS
from .measure import check_team_value
from .models import (
    CharacteristicRequest,
    CharacteristicResult,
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


def _get(pid: str) -> Project:
    p = store.get_project(pid)
    if p is None:
        raise HTTPException(404, "Project not found")
    if p.area is None:  # projects saved before the area block existed
        analysis.refresh_area(p)
    return p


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
        rules=rules.preset_rules("apartment_block"),
        created_at=analysis.now_iso(),
    )
    analysis.refresh_area(p)
    store.save_project(p)
    return p


@app.get("/api/projects/{pid}")
def get_project(pid: str) -> Project:
    return _get(pid)


@app.put("/api/projects/{pid}")
def update_project(pid: str, body: ProjectUpdate) -> Project:
    p = _get(pid)
    if body.name is not None:
        p.name = body.name.strip()
    if body.preset is not None:
        if body.preset not in rules.PRESETS:
            raise HTTPException(422, f"Unknown preset {body.preset}")
        p.preset = body.preset
        p.rules = rules.preset_rules(body.preset)
    if body.rules is not None:
        allowed = set(rules.rule_fields())
        unknown = [r.field_key for r in body.rules if r.field_key not in allowed]
        if unknown:
            raise HTTPException(422, f"Unknown field keys: {', '.join(unknown)}")
        p.rules = body.rules
    if body.team_sections is not None:
        p.team_sections = body.team_sections
    analysis.recheck(p)
    store.save_project(p)
    return p


@app.put("/api/projects/{pid}/values/{key}")
def put_team_value(pid: str, key: str, body: TeamValueIn) -> Project:
    """A team member fills or corrects a field. Stored apart from Locatan's; re-runs checks and cards, no refetch."""
    p = _get(pid)
    try:
        value = check_team_value(key, body.value)
    except ValueError as e:
        raise HTTPException(422, str(e)) from e
    p.team_values[key] = TeamValue(key=key, value=value, unit=body.unit, author=body.author.strip(),
                                   note=(body.note or "").strip() or None, entered_at=analysis.now_iso())
    analysis.recheck(p)
    store.save_project(p)
    return p


@app.delete("/api/projects/{pid}/values/{key}")
def delete_team_value(pid: str, key: str) -> Project:
    """Removes the team value: the Locatan value (or "no data") is back."""
    p = _get(pid)
    if key not in p.team_values:
        raise HTTPException(404, f"No team value for {key}")
    del p.team_values[key]
    analysis.recheck(p)
    store.save_project(p)
    return p


@app.post("/api/projects/{pid}/analyse")
async def analyse_project(pid: str) -> Project:
    p = _get(pid)
    try:
        p = await analysis.analyse(p)
    except locatan.LocatanError as e:
        p.analysis_error = str(e)
    store.save_project(p)
    return p


@app.get("/api/characteristics")
def list_characteristics() -> list[dict]:
    """What the configure step can offer, with the real source of each."""
    # Same keys as frontend/src/data/analysis.ts `Characteristic` (bar the skeleton widths, which are UI only).
    return [
        {"id": c.id, "title": c.title, "description": c.description, "source": c.source,
         "defaultSelected": c.default_selected, "analysingHint": c.analysing_hint, "needs": list(c.needs)}
        for c in characteristics.CHARACTERISTICS
    ]


@app.post("/api/projects/{pid}/results")
async def analyse_results(pid: str, body: ResultsRequest) -> ResultsResponse:
    """All selected result cards and their verdict in one call (Generate report)."""
    p = _get(pid)
    try:
        out = await analysis.analyse_selection(p, list(body.ids), body.intent)
    except locatan.LocatanError as e:
        raise HTTPException(502, str(e)) from e
    store.save_project(p)
    return out


@app.post("/api/projects/{pid}/characteristics/{cid}")
async def analyse_characteristic(pid: str, cid: str, body: CharacteristicRequest | None = None) -> CharacteristicResult:
    """One result card of the analysis flow, from real Locatan data. Call once per queued characteristic."""
    if cid not in characteristics.INFO:
        raise HTTPException(404, f"Unknown characteristic {cid}")
    p = _get(pid)
    try:
        result = await analysis.analyse_characteristic(p, cid, (body or CharacteristicRequest()).intent)
    except locatan.LocatanError as e:
        raise HTTPException(502, str(e)) from e
    store.save_project(p)
    return result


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

_dist = config.BACKEND_DIR.parent / "frontend" / "dist"
if _dist.exists():
    app.mount("/assets", StaticFiles(directory=_dist / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str) -> FileResponse:
        f = _dist / path
        return FileResponse(f if path and f.is_file() else _dist / "index.html")
