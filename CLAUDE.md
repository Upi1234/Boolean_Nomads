# Sòl

A workspace where a small team (architect, client, engineer) evaluates a plot of land. Draw a plot
on a map, pick what to analyse, the building type and the team's own criteria, and get one result
card per characteristic (good / look at / red flag / no data), a verdict and a PDF report, with
every figure cited from the Locatan API. Locatan fills what it can; the people using the app fill
in what it cannot and correct what they know better. Gaps in the data are expected, not a bug. In
these docs "the team" always means the users of a project (architect, client, engineer), never
the developers.
Hackathon build: HackEPS 2026, Locatan track.
**Hard deadline: Sun 29 Nov 2026, 11:00. Code freeze 09:00.**

Read before working: `docs/DESIGN.md` (product), `docs/PLAN.md` (status and what is next),
`docs/UI_SPEC.md` (the screens), `docs/REPORT_SPEC.md` (result cards, criteria and the report).
Field keys: `docs/locatan-fields.md`.

## Stack (do not change without asking)

- **Backend:** Python 3.11+, FastAPI, httpx, pydantic v2, shapely, sqlite3 (stdlib). No ORM.
- **Frontend:** TypeScript, React 19, Vite, Tailwind CSS 4, zustand (app state, saved to
  localStorage), MapLibre GL, `@turf/turf` (area, centroid), `@react-pdf/renderer` (the report
  PDF, loaded only when a report is opened). Hash routes, no router library. No UI kit.
- **No LLM.** Every sentence the app shows is template text written by code from measurements.
  Do not add an LLM or any other AI service without the user asking for it in chat.
- **Demo:** runs locally on the laptop; nothing is hosted. FastAPI serves the API and the built
  frontend (`frontend/dist`). A `Dockerfile` packages both in one image, optional.

## Layout

```
backend/
  app/main.py            FastAPI app, routes, static files
  app/locatan.py         the ONLY module that talks to Locatan (cache, retries, demo mode)
  app/sampling.py        polygon -> sample points (pure, tested)
  app/fields.py          which Locatan keys are fetched where; the team.* fields
  app/measure.py         raw answers -> Measurement, aggregation over sample points, team values, plot area
  app/criteria.py        the team's criteria: every threshold with its defaults per building type (pure, tested)
  app/characteristics.py the 8 result cards, the report charts and the verdict (pure, tested)
  app/rules.py           field-level rule engine and preset, used by the full analyse route (pure, tested)
  app/analysis.py        fetch on a copy, merge, build cards; re-run after edits without refetching
  app/store.py           SQLite: projects and the Locatan cache
  app/models.py          pydantic models = the data contract
  app/config.py          settings from backend/.env
  fixtures/              saved Locatan answers for DEMO_MODE (committed)
  tests/
frontend/src/
  App.tsx, main.tsx      app shell
  store.ts               all app state (zustand): projects, tabs, analysis flow, reports
  lib/api.ts             the ONLY module that calls /api
  lib/geocode.ts         address search (public geocoders, no keys)
  lib/route.ts           hash routes
  data/analysis.ts       characteristics, building types, result and criteria types (mirrors models.py)
  data/reportData.ts     everything the PDF shows, built from a report
  components/            TabBar, Dashboard, TopLeftBar, TopRightBar, LeftPanel, MapView, Toolbar, SearchBox, ...
  components/analysis/   the analysis flow: start card, define plot, configure panel, generating overlay, detail panel
  components/report/     report viewer (view / edit) and the PDF document
docs/                    DESIGN.md, PLAN.md, UI and report specs, locatan-fields.md
```

## Commands

```
# backend (Windows: .venv\Scripts\activate ; Linux/macOS: source .venv/bin/activate)
cd backend && python -m venv .venv && pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
pytest -q

# frontend (Vite proxies /api to :8000)
cd frontend && npm install && npm run dev
npm run build          # runs tsc -b, then vite build
```

Build into a temporary folder (`npm run build -- --outDir <tmp> --emptyOutDir`) when only checking
that it builds: a stale `frontend/dist` is served by the backend.

## How a run works

1. The plot, the analysis settings and every report live in the browser (zustand, localStorage).
2. "Finish & generate" calls `POST /api/projects` (the drawn corners), `PUT /api/projects/{id}/criteria`
   (building type and the team's criteria) and `POST /api/projects/{id}/results` (the ticked
   characteristics). Each run makes a new backend project; Locatan answers are cached, so a re-run
   of the same plot costs no Locatan call.
3. The answer (cards, verdict, deal-breakers, area, charts) is stored on the report in the browser.
   The PDF is built in the browser from it.

## Data contract (single source of truth: `backend/app/models.py`)

```
Measurement   { key, provider, label, value|null, unit, status, grain, source, source_url, licence,
                dataset_vintage, confidence, notes, aggregate?: {method, n, n_ok, min, max, mean, distinct},
                replaces?: Measurement }
  status: ok | absent | out_of_coverage | failed | licence_restricted
  provider: "locatan" | "team"
TeamValue     { key, value, unit, author, note, entered_at }
CharacteristicResult (camelCase) { id, status: good|look|flag|unknown, summary, metric, metricCaption,
                meaning, rows: [label, value][], sourceLine, measurements[], layer?, criteria }
Criteria      { thresholds: {key: number}, dealbreakers: id[] | null }   # only the team's changes
Verdict       { level: all_met|look_at|dealbreaker_failed|not_enough_data, label, summary }
ResultsResponse { results{id: CharacteristicResult}, verdict, dealbreakers[], area, charts, error }
AreaSummary   { drawn: Measurement, stated: Measurement|null, note }
Project       { id, name, polygon, area_m2, area, centroid, intent, criteria, dealbreakers, results,
                results_verdict, charts, measurements, team_values, samples, rules, checks, ... }
```

Characteristics: `terrain, elevation, flood, electricity, water, road, land, protected`.
Building types (`intent`): `single-family, semi-detached, small-block` (plus `house, extension,
agricultural` kept for saved projects).

Change the contract in `models.py` first, then `frontend/src/data/analysis.ts` and
`frontend/src/lib/api.ts`, in the same commit.

**One document, several data APIs.** Locatan is the primary provider (`provider: "locatan"`) and
must stay the main source: it is the sponsor's track. Any other data API gets its own module
`backend/app/providers/<name>.py` that returns the same `Measurement` shape with its own
`provider`, `source` and `source_url`. Do not add a provider without the user asking for it in
chat, and never use a second provider for a field Locatan already returns.

**The users are a provider too.** A member of the project team can enter a value for any field:
one Locatan leaves empty, or one the team knows better. It is stored in `Project.team_values`,
never written over the Locatan data. When the cards run, a team value becomes a `Measurement` with
`provider: "team"`, `status: "ok"`, `source: "Entered by <author>"`, `dataset_vintage: <entered_at
date>`, `confidence: null`, `notes: <note>`, and `replaces` set to the Locatan Measurement it stands
in for (null if there was none). Removing the team value brings the Locatan value back. Fields
Locatan never returns use keys prefixed `team.` (list in `docs/REPORT_SPEC.md`). The UI offers
the card fields (water and sewer, access to the plot, planning class) in the detail panel; a
report keeps its team values and sends them to the next run of the plot (each run is a new
backend project).

**The criteria are the team's own.** Every threshold lives in `criteria.THRESHOLDS`, with its
default per building type; no threshold constant anywhere else. A project stores only what the
team changed (`Project.criteria`). Each card carries a `criteria` sentence built from the values
actually used, marking the ones the team changed.

## API

```
GET  /api/health
GET  /api/characteristics                                -> what the configure step can offer
GET  /api/criteria/defaults?intent=                      -> every threshold with its default
POST /api/projects                  {name?, vertices | polygon}          -> Project
GET  /api/projects/{id}                                  -> Project (criteria included)
PUT  /api/projects/{id}/criteria    {thresholds?, dealbreakers?, intent?} -> Project
     partial; null = back to the default; re-runs cards, verdict and charts, no Locatan call
POST /api/projects/{id}/results     {ids, intent, dealbreakers?}         -> ResultsResponse
POST /api/projects/{id}/characteristics/{cid}  {intent}  -> one CharacteristicResult
PUT  /api/projects/{id}/values/{key}  {value, unit?, author, note?}      -> Project (no refetch)
DELETE /api/projects/{id}/values/{key}                   -> Project (back to the Locatan value)
PUT  /api/projects/{id}             {rules?, team_sections?, name?, preset?}
POST /api/projects/{id}/analyse                          -> Project (all report fields + rule checks)
GET  /api/fields ; GET /api/presets
```

The frontend uses `/projects`, `/projects/{id}/criteria`, `/projects/{id}/results` and
`/criteria/defaults`. The others are ready for the Next items in docs/PLAN.md.

Frontend routes: `#/dashboard`, `#/project/:id`. The report opens in a viewer over the map.

## Locatan cheat sheet

- Base `https://www.locatan.com`, header `Authorization: Bearer $LOCATAN_API_KEY`.
- `POST /v1/fetch` `{lat, lng, fields:[...]}` — free. Each field returns
  `status, value, unit, source, source_url, dataset_vintage, confidence`.
- `POST /v1/fetch/batch` `{locations:[{lat,lng}], fields:[...]}` — max 25 locations per call.
- `GET /v1/meta/fields` (public), `GET /v1/catalog/fields`, `GET /v1/coverage/country?country=ES` — discovery, free.
- `POST /v1/geocode` — free. Not used by the app today: address search uses public geocoders in the browser.
- `POST /v1/proximity` `{op:"nearest", origin:{lat,lng}, set:"@substations", mode:"straightline"}` — free in straight-line mode.
- **Paid, never call without the user saying so in chat:** `/v1/enrich` (EUR 0.25), `/v1/search` and
  `/v1/parcels/search` (EUR 0.05/page), driving proximity (EUR 0.02), `/v1/agent`. Always pass `max_cost_eur_cents`.
- A 200 response can contain failed fields: always read `partial_failures` and per-field `status`.
- Exact field keys live in `docs/locatan-fields.md`. **Never invent a field key.** If a key is not in that file, look it up in the catalogue first.
- The Locatan MCP server (`locatan_fetch`, `locatan_list_fields`, `locatan_country_coverage`) is for exploring during development. The app itself uses REST.

## Hard rules

1. **No number without a citation.** Every figure on a card, in the detail panel or in the PDF
   comes from a `Measurement` or the sample points, and its card shows the source line (source
   and vintage). A team-entered figure cites its author and date and is always visibly marked as
   team-entered; if it replaced a Locatan value, the Locatan value stays reachable.
2. **Text is written by code, never by a model.** Status, verdict and every sentence come from
   `characteristics.py`, `criteria.py` and `rules.py`. Nothing invents a number.
3. **Missing data is `unknown`, never a pass, until the team fills it in.** Any status other than
   `ok` gives `unknown`, whatever the criteria. Every unknown is shown as an open item ("No data"),
   not as an error. The app never guesses a value to fill a gap.
4. **Never state or imply that building is legally allowed.** Do not use the word "buildable".
   Verdict wording is fixed: "Meets all criteria" / "Meets criteria with points to look at" /
   "Deal-breaker failed" / "Not enough data". The criteria are the team's own, never presented as
   planning or legal rules. Planning and zoning are team-filled, and a team-entered planning class
   does not change this rule.
5. **Secrets stay on the server.** The only key is `LOCATAN_API_KEY`, in `backend/.env`
   (git-ignored). The browser never calls Locatan. It may call only the public, keyless services
   it uses today: the geocoders in `lib/geocode.ts` and the basemap tiles in `MapView.tsx`.
6. **Cache everything from Locatan** in SQLite keyed by (rounded lat/lng, field set). `DEMO_MODE=1`
   serves `fixtures/` with no network at all.
7. **No dead controls.** A button or tool that does nothing is not rendered. Anything under
   "Won't" in docs/PLAN.md is not built, even as a stub.
8. The map is generic: the user can go anywhere and search any address. Data depth is only
   promised for Catalonia. Outside it, say so in the UI; never hard-code a city, and never block
   drawing outside Catalonia.

## Working rules for Claude

- Follow `docs/PLAN.md`. Before the code freeze, only fix what breaks the demo path.
- One task per session, small diffs. Run `pytest -q` and `npm run build` (or `tsc -b`) before saying done.
- `git pull` before starting and after finishing.
- Do not add dependencies, change the stack, or restructure folders without asking.
- `sampling.py`, `criteria.py`, `characteristics.py` and `rules.py` are pure and must have tests.
  UI components do not need tests.
- Match `docs/UI_SPEC.md`.
- Plain, boring code. No auth, no websockets, no background workers, no migrations framework.
- Never run `git push --force`, never commit `.env`, never delete `fixtures/`.
- If something in docs/DESIGN.md is marked [UNVERIFIED] and the code depends on it, say so instead of guessing.
