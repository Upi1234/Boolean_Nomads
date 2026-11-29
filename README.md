# Smart Valley

**Draw a plot, set your criteria, get the site report, every number cited.**

Smart Valley helps a small team (architect, client, engineer) judge a piece of land before anyone
commits to it. Draw the plot on a map, choose what to analyse and what you want to build, and
in under a minute each characteristic comes back as a card with a clear status, what it means
for building, and the official source behind every figure. The result opens as a report the team
can annotate and download as a PDF for the client.

Built in one weekend at HackEPS 2026 for the Locatan track ("Build a real business with Locatan").

## What it does

1. **Draw the plot** anywhere on the map (satellite or street view, address search).
2. **Configure the analysis:** pick from 8 characteristics (terrain & slope, elevation, flood
   risk, electricity supply, water & sewer, main road access, land cover, protected areas), the
   building type (single-family, semi-detached, small block), and the team's **own criteria**:
   the thresholds for good / look at / red flag, and which results are deal-breakers.
3. **Get the result:** one card per characteristic (Good, Look at, Red flag, or No data), a
   verdict (Meets all criteria / Meets criteria with points to look at / Deal-breaker failed /
   Not enough data), a coloured map layer from the sample points inside the plot.
4. **Hand it over:** a report with the verdict, a map snapshot, a section per characteristic,
   charts (slope classes, elevation of the sample points, distances), the team's notes and the
   sources. Download as PDF.

## How the verdict works

- **The team decides what a good plot is.** Every threshold is visible and editable, prefilled
  for the building type ("good up to a median slope of 12%, red flag above 30%"). Each card says
  exactly which criteria it was judged by and marks what the team changed.
- **Code decides, not AI.** Statuses, the verdict and every sentence are computed by plain,
  tested Python from the measurements. The same plot always gets the same result.
- **No data is never a pass.** When Locatan has nothing for a field, the card says "No data"
  and a deal-breaker without data gives "Not enough data".
- **Never a legal answer.** The app does not say whether building is allowed: planning and zoning
  are for the ajuntament. The criteria are the team's own, not planning rules.

## How it uses Locatan

- Up to 24 sample points inside the plot are fetched in one `fetch/batch` call (slope, elevation,
  aspect, river flood zones and depths, land cover and use, Natura 2000), plus one `fetch` at the
  plot's centre (nearest substation and high-voltage line, grid capacity, main road, railway,
  airport, nearest Natura 2000 site).
- Per-point values are aggregated (median slope, height range, any point in a flood zone, land
  cover shares) and drawn as cells on the map.
- Every figure keeps Locatan's source, unit, dataset vintage and confidence; a failed or missing
  field is shown as such, never filled in.
- Only free endpoints are used. Every answer is cached, so re-running a plot costs no call, and
  `DEMO_MODE=1` serves saved answers with no network at all.

## Run it

Requirements: Python 3.11+, Node 20.19+ or 22.12+, a Locatan API key.

```bash
# backend
cd backend
python -m venv .venv
.venv/bin/pip install -r requirements.txt        # Windows: .venv\Scripts\pip
cp .env.example .env                              # then set LOCATAN_API_KEY
.venv/bin/uvicorn app.main:app --reload --port 8000

# frontend (another terminal; Vite proxies /api to :8000)
cd frontend
npm install
npm run dev                                       # http://localhost:5173
```

Without a key, set `DEMO_MODE=1` in `backend/.env`: the plot the app opens on (Vallvidrera,
Barcelona) and a few others are answered from `backend/fixtures/`.

Or as one process: `cd frontend && npm run build`, then start uvicorn as above and open
http://localhost:8000 (FastAPI serves the built app).

Optional, the same in one Docker image:

```bash
docker build -t smart-valley .
docker run -p 8000:8000 --env-file backend/.env smart-valley     # http://localhost:8000
docker run -p 8000:8000 -e DEMO_MODE=1 smart-valley               # no network
```

Tests: `cd backend && pytest -q`. Type check and build: `cd frontend && npm run build`.

## Stack

FastAPI, httpx, pydantic, shapely and SQLite on the backend; React, TypeScript, Vite, Tailwind,
MapLibre GL, zustand and react-pdf on the frontend. No LLM.

## Docs

- [DESIGN.md](DESIGN.md): the problem, the persona, the ideas we dropped, the MVP and the business case.
- [PLAN.md](PLAN.md): status and what is next.
- [docs/REPORT_SPEC.md](docs/REPORT_SPEC.md): every card's logic, the criteria and their defaults, the report.
- [docs/UI_SPEC.md](docs/UI_SPEC.md): the screens.
- [docs/locatan-fields.md](docs/locatan-fields.md): the Locatan fields we checked and use.

## Not covered yet

- Analysis depth is promised for Catalonia; the map works everywhere and says so outside it.
- Water and sewer connection, access to the plot and the planning class are not open data: the
  team records them in the result's detail panel, signed with a name; they show as entered by
  that person, never as source data.
- Projects are kept in the browser; sharing one project across the team by link is next.
- No legal assessment, no 3D, no accounts.

Team: Artem and Hugo.
