"""FastAPI app: routes and (when built) the frontend static files."""

from __future__ import annotations

import secrets

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import analysis, characteristics, config, locatan, rules, store
from .fields import BY_KEY
from .models import CharacteristicRequest, CharacteristicResult, Project, ProjectCreate, ProjectUpdate
from .sampling import PolygonError, sample

app = FastAPI(title="SiteScout")


def _get(pid: str) -> Project:
    p = store.get_project(pid)
    if p is None:
        raise HTTPException(404, "Project not found")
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
        unknown = [r.field_key for r in body.rules if r.field_key not in BY_KEY]
        if unknown:
            raise HTTPException(422, f"Unknown field keys: {', '.join(unknown)}")
        p.rules = body.rules
    if body.team_sections is not None:
        p.team_sections = body.team_sections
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
    return [
        {"id": c.id, "title": c.title, "description": c.description, "source": c.source, "needs": list(c.needs)}
        for c in characteristics.CHARACTERISTICS
    ]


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
    return [
        {"key": f.key, "label": f.label, "section": f.section, "grain": f.grain}
        for f in BY_KEY.values()
        if f.key in rules.rule_fields()
    ]


# ---------- Built frontend (production / Docker) ----------

_dist = config.BACKEND_DIR.parent / "frontend" / "dist"
if _dist.exists():
    app.mount("/assets", StaticFiles(directory=_dist / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str) -> FileResponse:
        f = _dist / path
        return FileResponse(f if path and f.is_file() else _dist / "index.html")
