# Build plan

Written Sat 28 Nov, 18:00. Deadline Sun 29 Nov, 11:00. Submission format is announced at 08:00.
Roles: **Artem = backend (Python)**, **Hugo = frontend (TypeScript/React)**. Each works only
in his own folder, so git conflicts stay rare.

Rule for the whole night: a phase is done only when its "Check" passes. Do not start the next
phase before that. Do not touch Should items before Phase 3 is done.

## Scope against the sketch

| Sketch element | Decision |
|---|---|
| Three-column layout, top bar, Share | Build (Must) |
| Site checks list with status + source | Build (Must). This is the criteria checklist |
| Verdict pill | Build, with new wording (no "buildable") |
| Polygon + area badge | Build (Must) |
| Report document | Build (Must) as the Report tab. Not in the sketch |
| Team sections (planning, site visit) | Build (Must), right panel + report |
| Team values ("No data · Add value", edit any value) | Build (Must). Gaps in the Locatan data are filled in the app by its users (the project team: architect, client, engineer), not by us as developers |
| Sticky notes and comment pins with threads | Should #1. No @mentions, no files |
| Satellite layer | Should #2 (one WMS layer, cheap) |
| Slope colours inside the plot | Should #3, drawn from our own sample points |
| Sign-off chips, Go / No-go | Could |
| Flood zones WMS layer | Could |
| 3D, photos, document attachments, measure, house option, cut/fill, accounts, live cursors | Won't. Not rendered at all |

## Phase 0: setup and the data question (18:00 to 19:15, both)

1. Create the GitHub repo. Copy in `CLAUDE.md`, `PLAN.md`, `DESIGN.md`, `docs/`. Save the sketch as `docs/sketch.png`.
2. `.gitignore`: `.env`, `.venv/`, `node_modules/`, `dist/`, `*.db`, `__pycache__/`.
3. Keys: Locatan API key (console at locatan.com/platform), Gemini key (AI Studio). Put both in `backend/.env`:
   `LOCATAN_API_KEY=`, `GEMINI_API_KEY=`, `GEMINI_MODEL=` (a current Flash model from AI Studio), `DEMO_MODE=0`.
4. Install the Claude Code tools listed at the bottom of this file.
5. **Artem, the most important hour of the project:** find out what Locatan really returns.
   Prompt: *"Using the Locatan MCP tools, check coverage for ES, list all fetch fields, and call
   locatan_fetch for 41.6176, 0.6200 (Lleida) and for one point near the Segre river with every
   field relevant to a building plot: terrain, slope, flood, wildfire, other hazards, climate,
   solar, wind, land cover, protected areas, connectivity, demographics, housing. Also list the
   proximity sets. Write docs/locatan-fields.md: a table of key, unit, description, status at
   each point, example value, source. Mark which report section each belongs to."*
6. From that file, decide together (15 minutes, no more):
   - the 6 to 8 rules of the "apartment block" preset (only fields that came back `ok`);
   - the rehearsed demo plot. The map itself is generic (search any address, draw anywhere), but
     the pitch still needs one plot you know the result of: a place where one deal-breaker fails
     (likely flood, near a river) and the rest pass. Any town in Catalonia is fine;
   - whether a slope field exists. If not, slope is computed from sampled elevations (Phase 1).
7. Hugo meanwhile: scaffold. Prompt: *"Scaffold the repo exactly as described in CLAUDE.md: backend
   FastAPI app with a /api/health route, frontend Vite React TS Tailwind with react-router and the
   three routes as empty pages, Vite proxy for /api. Nothing else."*

**Check:** `docs/locatan-fields.md` exists with real values; both dev servers run; first commit pushed.
**If Locatan returns too little for Lleida:** try Barcelona (the sketch uses Vallvidrera). Tell the mentor what is missing; `/v1/field-requests` exists for that.

## Phase 1: walking skeleton (19:15 to 22:30)

Goal: draw a plot, click Analyse, see real Locatan values in the left panel. Ugly is fine.

**First 20 minutes, together:** write `backend/app/models.py` and `backend/fixtures/demo_project.json`
(a complete Project with invented but realistic values). Hugo builds against the fixture; Artem
makes the real thing return the same shape.

Artem:
1. `store.py`: SQLite, table `projects(id TEXT PRIMARY KEY, json TEXT, updated_at)`, table `cache(key, json)`. IDs: 8 random URL-safe characters.
2. `sampling.py`: polygon -> centroid + vertices + interior grid, max 25 points (one batch call). Tests.
3. `locatan.py`: `fetch_batch(points, fields)` with cache, 15 s timeout, one retry, `partial_failures` kept. Aggregate per field into a `Measurement` (min, max, mean, n; categorical fields: most common value, flag if mixed; hazards: worst value). `nearest(point, set)` for proximity.
4. Routes: create project, get project, analyse.

Hugo:
1. Landing page: generic Catalonia-wide map, address search, draw polygon with Geoman, area with turf, POST, redirect. (Artem adds `GET /api/geocode`.)
2. Workspace shell: three columns and top bar from `docs/UI_SPEC.md`, loading the fixture, then the real API.
3. ChecksPanel listing measurements (plain list for now).

**Check:** in a browser, draw a plot in Lleida, click Analyse, real values with sources appear in under a minute. Reload: still there.

## Phase 2: criteria, verdict, report (22:30 to 01:30)

Artem:
1. `rules.py`: `evaluate(rules, measurements) -> checks`, `verdict(checks) -> {text, passed, total, failed_dealbreakers}`. Pure, tested, including the unknown cases.
2. Presets as JSON in `backend/app/presets/apartment_block.json`. `GET /api/presets`, `GET /api/fields`.
3. `PUT /api/projects/{id}` with new rules re-evaluates without refetching.
4. `report.py`: build the section structure of `docs/REPORT_SPEC.md`; Gemini call for prose with the digit check and the template fallback.
5. Team values: `Project.team_values`, `PUT` / `DELETE /api/projects/{id}/values/{key}`, merge into
   measurements as `provider: "team"` (Locatan value kept in `replaces`), the `team.*` keys from
   `docs/REPORT_SPEC.md` in `GET /api/fields`, and one team rule in the preset
   (`team.water_connection != "none"`, preference). Tests for the merge and for checks on team values.

Hugo:
1. ChecksPanel as in the sketch: dot, label, status word, value line, source line, click popover.
2. Verdict pill. Edit-criteria panel with threshold inputs and the deal-breaker toggle.
3. Report page: header, checklist and all 13 sections, `<Figure>` popover, sources table, print CSS.
4. Team sections: two textareas in the right panel and in the report, saved with PUT.
5. Team values: "Add value" on every "No data" row, "Edit value" in every popover, "Team" tag and
   "Entered by" source line.

**Check:** change the slope (or any) threshold, the row flips colour and the verdict changes. Enter a water connection on the "No data" row: it turns green, cites the author, and survives a reload; remove it and it is "No data" again. The report shows every section; clicking any number shows its source. Disable the Gemini key: the report still renders.

## Phase 3: share, demo safety, deploy (01:30 to 03:30)

1. Share button copies the link; opening it in a private window shows the same project and notes. (Mostly done already: check it.)
2. Rehearsed demo plot: analyse it once, export the Project and raw Locatan responses to `fixtures/`. `DEMO_MODE=1` serves them offline. "Open the demo project" link on the landing page. Seed the demo project into SQLite at startup if it is missing.
3. Dockerfile: build frontend, copy `dist` into the image, `uvicorn app.main:app --host 0.0.0.0 --port $PORT`. FastAPI serves `dist` with a fallback to `index.html` for unknown non-API paths.
4. Deploy (see Hosting). Run the full demo path on the public URL from a phone and a second laptop.

**Check:** the 7-step demo path from DESIGN.md works on the public URL, and again with the laptop's wifi off against localhost with `DEMO_MODE=1`.

**Cut order if you are behind at 02:00** (from DESIGN.md): correcting values Locatan did return (keep filling empty ones), then the free-text team sections, then the share link, then sources on click (keep the sources table).

## Phase 4: Should items, strictly in this order (03:30 onwards, only if Phase 3 passed)

1. Notes and comment pins with threads (annotations routes + pins + Discussion panel). About 2 h.
2. Satellite toggle (PNOA WMS from IGN; verify the URL and layer name in their capabilities document first). About 30 min.
3. Slope colours: colour the sample grid cells inside the polygon by slope class. About 1.5 h.
4. Second and third preset (house, warehouse). About 1 h.

Stop adding features at 07:30 whatever the state.

## Phase 5: pitch (08:00 to 11:00)

- 08:00 read the announced format. 08:00 to 09:00 fix only bugs on the demo path. **09:00 code freeze.**
- README: what it is, the link, how to run, screenshot, how Locatan is used, what is not covered.
- Slides: problem, who pays, demo, how the verdict works, business model, what is unverified and next.
- Rehearse the demo twice with a timer. Wake the hosted app 10 minutes before presenting. Keep the local `DEMO_MODE=1` copy open in a second tab.

## Hosting

- **Primary: Render, free web service, Docker.** Connect the GitHub repo, set the three env vars, deploy.
  Two limits to plan around: it sleeps after 15 minutes idle (first load can take up to a minute), and
  its disk is wiped on restart. That is why the demo project is seeded from `fixtures/` at startup.
- **Fallback: laptop + tunnel.** `uvicorn` locally and `cloudflared tunnel --url http://localhost:8000` gives a public URL in a minute.
- Vultr (in DESIGN.md as a Could) only makes sense if a sponsor prize depends on it: a raw VM costs you an hour.

## Git, for two people

Commit small and often. Before every push: `git pull --rebase`. Artem only edits `backend/`,
Hugo only `frontend/`. `models.py` + `types.ts` change together, announced out loud.

## Claude Code setup (both laptops, Phase 0)

1. Locatan MCP: `claude mcp add --transport http --scope user locatan https://www.locatan.com/mcp`, then `/mcp` in Claude Code and sign in.
2. Frontend design skill: `/plugin install frontend-design@claude-plugins-official` (if it is not found, open `/plugin` and search "frontend-design" in the Discover tab).
3. Playwright MCP, so Claude can open the running app and compare it to the sketch: `claude mcp add playwright npx @playwright/mcp@latest`. Hugo only.
4. Nothing else. Every extra plugin costs context and usage.

Usage on a Pro plan is limited and you will be working for about 15 hours:
- one task per session, `/clear` between tasks;
- start in plan mode for anything touching more than two files, read the plan, then let it build;
- paste the exact error text instead of describing it;
- do not ask Claude to "improve" or "review everything".
