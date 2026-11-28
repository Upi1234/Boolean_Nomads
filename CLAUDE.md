# SiteScout

Shared workspace where a small team (architect, client, engineer) evaluates a plot of land.
Draw a plot on a map, get site checks against the team's own criteria plus a site analysis
report, with every figure cited from the Locatan API. Locatan fills what it can; the people using
the app fill in what it cannot (planning class, water and sewer connection, site visit) and
correct what they know better. Gaps in the data are expected, not a bug. In these docs "the team"
always means the users of a project (architect, client, engineer), never the developers.
Hackathon build: HackEPS 2026, Locatan track.
**Hard deadline: Sun 29 Nov 2026, 11:00. Code freeze 09:00.**

Read before working: `DESIGN.md` (product), `PLAN.md` (what to build, in what order),
`docs/UI_SPEC.md` (layout, from `docs/sketch.png`), `docs/REPORT_SPEC.md` (the report document).

## Stack (do not change without asking)

- **Backend:** Python 3.11+, FastAPI, httpx, pydantic v2, shapely, sqlite3 (stdlib). No ORM.
- **Frontend:** TypeScript, React 18, Vite, Tailwind CSS, react-router, Leaflet + react-leaflet,
  `@geoman-io/leaflet-geoman-free` (drawing), `@turf/turf` (area, centroid). No state library, no UI kit.
- **LLM:** Gemini through the `google-genai` Python SDK. Model name comes from `GEMINI_MODEL` in `.env`.
- **Deploy:** one Docker image. FastAPI serves the API and the built frontend (`frontend/dist`).

## Layout

```
backend/
  app/main.py          FastAPI app, routes, static mount
  app/locatan.py       the ONLY module that talks to Locatan
  app/sampling.py      polygon -> sample points
  app/rules.py         criteria engine (pure functions, no I/O)
  app/report.py        builds the report document; the only module that calls the LLM
  app/store.py         SQLite persistence
  app/models.py        pydantic models = the data contract
  fixtures/            cached Locatan responses + demo project (committed)
  tests/
frontend/src/
  api.ts               typed client for /api
  types.ts             mirrors backend/app/models.py
  pages/               Landing, Workspace (map), Report
  components/          TopBar, ChecksPanel, LayersPanel, MapCanvas, Toolbar, DiscussionPanel, ...
docs/                  specs, sketch.png, locatan-fields.md
```

## Commands

```
# backend (Windows: .venv\Scripts\activate ; Linux/macOS: source .venv/bin/activate)
cd backend && python -m venv .venv && pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
pytest -q

# frontend (Vite proxies /api to :8000)
cd frontend && npm install && npm run dev
npm run build && npx tsc --noEmit
```

## Data contract (single source of truth: `backend/app/models.py`)

```
Measurement { key, provider, label, value|null, unit, status, source, source_url, licence,
              dataset_vintage, confidence, aggregate?: {min, max, mean, n}, replaces?: Measurement }
  status: ok | absent | out_of_coverage | failed | licence_restricted
  provider: "locatan" | "team" | <other API>
TeamValue   { key, value, unit, author, note, entered_at }
Rule        { id, field_key, op: "<="|">="|"=="|"!="|"<"|">", threshold, kind: dealbreaker|preference, label }
Check       { rule, measurement, result: pass|fail|unknown }
Project     { id, name, polygon (GeoJSON), area_m2, preset, rules[], measurements{}, team_values{},
              checks[], report, team_sections{planning_legal, site_visit}, annotations[], analysed_at }
Annotation  { id, kind: note|comment, lat, lng, author, text, replies[], resolved, created_at }
```

Change the contract in `models.py` first, then `types.ts`, in the same commit.

**One document, several data APIs.** The report is a single document per project. Its figures
may come from more than one API. Locatan is the primary provider (`provider: "locatan"`) and
must stay the main source: it is the sponsor's track. Any other data API gets its own module
`backend/app/providers/<name>.py` that returns the same `Measurement` shape with its own
`provider`, `source` and `source_url`. `report.py` and `rules.py` never care where a
Measurement came from. Do not add a provider without the user asking for it in chat, and
never use a second provider for a field Locatan already returns.

**The users are a provider too.** A member of the project team (someone using the app) can enter a value for any field: one Locatan
leaves empty (`absent`, `failed`, `out_of_coverage`, or a field Locatan never has), or one the
team knows better (for example after the site visit). It is stored in `Project.team_values`, never
written over the Locatan data. When checks and the report run, a team value becomes a
`Measurement` with `provider: "team"`, `status: "ok"`, `source: "Entered by <author>"`,
`dataset_vintage: <entered_at date>`, `confidence: null`, `notes: <note>`, and `replaces` set to
the Locatan Measurement it stands in for (null if there was none). Removing the team value brings
the Locatan value back. Fields Locatan never returns use keys prefixed `team.` (list in
`docs/REPORT_SPEC.md`); every other key must be a real Locatan key.

## API

```
POST /api/projects                  {name, polygon}      -> Project
GET  /api/projects/{id}                                  -> Project
PUT  /api/projects/{id}             {rules?, team_sections?, name?, preset?}
PUT  /api/projects/{id}/values/{key}  {value, unit?, author, note?}   -> Project (re-runs checks, no refetch)
DELETE /api/projects/{id}/values/{key}                     -> Project (back to the Locatan value)
POST /api/projects/{id}/analyse                          -> Project (fetch + checks + report)
POST /api/projects/{id}/annotations ; PUT/DELETE /api/projects/{id}/annotations/{aid}
GET  /api/geocode?q=                address search for the map (proxies Locatan geocode)
GET  /api/fields                    fields that can be used in rules
GET  /api/presets
```

Frontend routes: `/` (new plot), `/p/:id` (workspace), `/p/:id/report` (document, print-ready).

## Locatan cheat sheet

- Base `https://www.locatan.com`, header `Authorization: Bearer $LOCATAN_API_KEY`.
- `POST /v1/fetch` `{lat, lng, fields:[...]}` — free. Each field returns
  `status, value, unit, source, source_url, dataset_vintage, confidence`.
- `POST /v1/fetch/batch` `{locations:[{lat,lng}], fields:[...]}` — max 25 locations per call.
- `GET /v1/meta/fields` (public), `GET /v1/catalog/fields`, `GET /v1/coverage/country?country=ES` — discovery, free.
- `POST /v1/geocode` — address to coordinates, free. Used by the map search box (through our backend).
- `POST /v1/proximity` `{op:"nearest", origin:{lat,lng}, set:"@substations", mode:"straightline"}` — free in straight-line mode.
- **Paid, never call without the user saying so in chat:** `/v1/enrich` (EUR 0.25), `/v1/search` and
  `/v1/parcels/search` (EUR 0.05/page), driving proximity (EUR 0.02), `/v1/agent`. Always pass `max_cost_eur_cents`.
- A 200 response can contain failed fields: always read `partial_failures` and per-field `status`.
- Exact field keys live in `docs/locatan-fields.md`. **Never invent a field key.** If a key is not in that file, look it up in the catalogue first.
- The Locatan MCP server (`locatan_fetch`, `locatan_list_fields`, `locatan_country_coverage`) is for exploring during development. The app itself uses REST.

## Hard rules

1. **No number without a citation.** Every figure shown in the UI or report comes from a
   `Measurement` and renders with its source, unit, vintage and confidence reachable in one click.
   A team-entered figure cites its author and date, and is always visibly marked as team-entered;
   if it replaced a Locatan value, the Locatan value stays reachable in the same popover.
2. **The LLM never produces or alters numbers.** It receives the finished check list and
   measurements and writes prose only. Pass/fail is computed in `rules.py`. If the LLM call
   fails or times out (10 s), fall back to the template text in `report.py`. The app must work with no LLM.
3. **Missing data is `unknown`, never a pass, until the team fills it in.** Any status other than
   `ok` gives `unknown`. Every unknown is shown as an open item the team can fill ("No data · Add
   value"), not as an error. The app never guesses a value to fill a gap.
4. **Never state or imply that building is legally allowed.** Do not use the word "buildable".
   Verdict wording is fixed: "Meets all criteria" / "Meets criteria with points to look at" /
   "Deal-breaker failed" / "Not enough data". Planning and zoning are team-filled, and a
   team-entered planning class does not change this rule.
5. **Secrets stay on the server.** Keys only in `backend/.env` (git-ignored). The browser never calls Locatan or Gemini.
6. **Cache everything from Locatan** in SQLite keyed by (rounded lat/lng, field set). `DEMO_MODE=1`
   serves `fixtures/` with no network at all.
7. **No dead controls.** A button that does nothing is not rendered. Scope is in `PLAN.md`; anything under "Won't" is not built, even as a stub.
8. The map is generic: the user can go anywhere and search any address. Data depth is only
   promised for Catalonia. If Locatan returns `out_of_coverage`, say so in the UI; never
   hard-code a city, and never block drawing outside Catalonia.

## Working rules for Claude

- Follow `PLAN.md` phase order. Do not start a Should item until the full demo path works end to end.
- One task per session, small diffs, run `pytest -q` and `npx tsc --noEmit` before saying done.
- Do not add dependencies, change the stack, or restructure folders without asking.
- `rules.py` and `sampling.py` are pure and must have tests. UI components do not need tests.
- Match `docs/UI_SPEC.md`. When the spec and the sketch disagree, the spec wins.
- Plain, boring code. No auth, no websockets, no background workers, no migrations framework.
- Never run `git push --force`, never commit `.env`, never delete `fixtures/`.
- If something in DESIGN.md is marked [UNVERIFIED] and the code depends on it, say so instead of guessing.
