# Plan

Status as of Sun 29 Nov, night. **Code freeze 09:00, deadline 11:00.** Submission format is
announced at 08:00.
Roles: **Artem = backend (Python)**, **Hugo = frontend (TypeScript/React)**. Each works in his own
folder unless the other agrees, so git conflicts stay rare.

Rule until the freeze: only fix what breaks the demo path (DESIGN.md section 6). No new features.

## Built

- Map shell: project tabs and Dashboard, search (public geocoders), satellite / street map,
  coverage banner outside Catalonia. Projects, plots and reports saved in the browser.
- Analysis flow: start card, draw plot, configure panel (Plot, What to analyse, Building intent,
  Criteria, Review), generating animation, result cards in the left column, detail panel with the
  map layer.
- Backend: Locatan fetch with cache and demo mode, sampling, the 8 characteristic cards, the
  verdict, charts, team values (API only), drawn vs stated plot area, the team's criteria
  (`PUT /criteria` re-runs without a Locatan call). 131 tests.
- Report viewer: the PDF (cover, verdict and the team's deal-breakers, map snapshot, summary,
  one section per characteristic with its criteria line, charts, building intent, notes,
  sources), edit mode, download.
- Gemini / any LLM: removed from the plan and the settings. All text is written by code.

## Fixed before the freeze

- Invented seed comments (with a made-up €18,000) no longer reach the PDF; removed from saved
  projects too.
- Start card no longer says "check if you can build on it" (rule 4).
- Toolbar shows only Select and Draw plot; Measure, Comment, Note, Hand and the detail panel's
  "Comment on this" are hidden until they work (rule 7).
- "Location" in the flow is the drawn plot's coordinates, not a hard-coded "Vallvidrera" (rule 8);
  the first project is "Untitled analysis" with no assumed place.
- The demo plot outline, its area label and the placeholder slope / "flattest area" geometry are
  gone from the map.
- Demo fixtures re-exported: the Vallvidrera plot runs fully offline with `DEMO_MODE=1`.
- A self-crossing outline gets a plain message. README added.
- The team's answers: water and sewer, access to the plot and planning class, in the detail
  panel; signed with a name, optional source; cards, verdict, charts, map and PDF update with no
  Locatan call; kept across re-runs.
- UI audit (29 Nov): the PDF summary cites the datasets really used; a failed re-run keeps the
  earlier report and says so; star, help, "Reset choices", the app menu and the avatar removed;
  no text asks users to enter values; "Not judged" badge for land cover; one rounded drawn-area
  figure; clearer hints, errors and coverage banner; "Locating…" in search; metric scale bar
  instead of a zoom percentage; the PDF flows without a near-blank page 2; "town hall" and "river
  basin authority" instead of Catalan-only names; fixed-height configure panel.

## Open issues

1. **Share** copies a link that only reopens the project in the same browser. Fine for the demo
   if nobody opens it elsewhere; say so if asked.
2. **Water & sewer stays "No data" until the team answers** in its detail panel; Land cover is
   never judged. Both start unticked.
3. **An uncached plot takes about 30 s** (the UI now says "under a minute"). Run the demo plot once
   before presenting, or use `DEMO_MODE=1`.

## Before the freeze (in this order)

1. The UI fixes from the audit (Tier 1 first).
2. Run the demo path from DESIGN.md twice on the demo laptop (see "Running the demo"): with live
   Locatan, and with `DEMO_MODE=1` and the wifi off.
3. Add a screenshot to the README.

## Pitch (08:00 to 11:00)

- 08:00 read the announced format. 08:00 to 09:00 fix only bugs on the demo path. **09:00 code freeze.**
- Slides: problem, who pays, demo, how the verdict works (the team's criteria, code not AI, no
  data is never a pass), business model, what is unverified and next.
- Rehearse the demo twice with a timer. 10 minutes before presenting, start the app and run the
  demo plot once, so its answers are cached and the run on stage is quick.

## Next (after the hackathon)

1. Team values for the other fields: the stated plot area (`team.plot_area_m2`, report header),
   permitted use, maximum height, setback, gas; and correcting a Locatan value (e.g. the slope
   after a survey). The backend accepts them already.
2. Projects on the server, opened from the Share link by the whole team (the backend already
   stores projects; the browser keeps its own copy today).
3. Planning and legal / Site visit text boxes, on screen and in the PDF.
4. Comments and notes on the map with threads, sign-offs (`RightPanel.tsx` is a start).
5. The full 13-section site report (`docs/REPORT_SPEC.md`, "Next").
6. Won't, even then: 3D, legal buildability, LLM-written text.

## Running the demo

The demo runs locally on the laptop; nothing is hosted.

- **One process:** `cd frontend && npm run build`, then `cd backend && uvicorn app.main:app --port 8000`
  and open http://localhost:8000 (FastAPI serves the built app). Rebuild after any frontend change:
  a stale `frontend/dist` is served as it is.
- **Or the dev servers:** uvicorn on :8000 and `npm run dev`, open http://localhost:5173.
- **No wifi, or Locatan slow:** set `DEMO_MODE=1` in `backend/.env` and restart uvicorn. The
  Lleida demo plot and the Vallvidrera backup answer from `backend/fixtures/` with no network.
- **The script:** DESIGN.md, "Demo path". Before presenting, run it once live so the answers are
  cached, then once offline. If you change the demo plot, run it live and re-export the fixtures:
  `python -m app.locatan` in `backend/`.
- **One browser tab only.** Projects are saved in the browser, and two tabs overwrite each other.
  For a clean Dashboard, use a fresh browser profile (or clear the site's data) and prepare only
  the demo project.

## Git, for two people

Commit small and often. Before every push: `git pull --rebase`. Artem edits `backend/`, Hugo
`frontend/`, unless agreed otherwise. `models.py` and `frontend/src/data/analysis.ts` +
`lib/api.ts` change together, announced out loud.

## Claude Code setup

1. Locatan MCP: `claude mcp add --transport http --scope user locatan https://www.locatan.com/mcp`, then `/mcp` and sign in.
2. Nothing else unless needed: every extra plugin costs context and usage.

One task per session, `/clear` between tasks; paste exact error text; do not ask Claude to
"improve" or "review everything".
