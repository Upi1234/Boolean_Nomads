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

## Open issues against the hard rules (decide before the freeze: fix or hide)

1. **Dead controls (rule 7):** Measure (distance, area, elevation profile), Comment, Note and Hand
   in the bottom toolbar only highlight; they do nothing. Hide them, or build them after the freeze.
2. **Hard-coded place (rule 8):** the configure panel's Plot and Review steps always say
   "Location: Vallvidrera" (`ConfigurePanel.tsx`). Use the project's location, or drop the row.
3. **Share** copies a link that only reopens the project in the same browser. Fine for the demo
   if nobody opens it elsewhere; say so if asked.
4. **Demo fixtures:** `backend/fixtures/locatan_cache.json` has points near Lleida and near
   41.507, 2.005, not the Vallvidrera plot the app opens on. Analyse the demo plot once with live
   Locatan, export the fixtures, and check it with `DEMO_MODE=1` and the wifi off.

## Before the freeze (in this order)

1. Fix open issues 1, 2 and 4.
2. Run the demo path from DESIGN.md twice: live, and with `DEMO_MODE=1`.
3. Commit, push, build the Docker image, deploy (see Hosting), run the demo path on the public URL.
4. README: what it is, the link, how to run, a screenshot, how Locatan is used, what is not covered.

## Pitch (08:00 to 11:00)

- 08:00 read the announced format. 08:00 to 09:00 fix only bugs on the demo path. **09:00 code freeze.**
- Slides: problem, who pays, demo, how the verdict works (the team's criteria, code not AI, no
  data is never a pass), business model, what is unverified and next.
- Rehearse the demo twice with a timer. Wake the hosted app 10 minutes before presenting. Keep the
  local `DEMO_MODE=1` copy open in a second tab.

## Next (after the hackathon)

1. Team values in the UI: "No data · Add value" on a card, edit and remove in the detail panel
   (backend routes exist).
2. Projects on the server, opened from the Share link by the whole team (the backend already
   stores projects; the browser keeps its own copy today).
3. Planning and legal / Site visit text boxes, on screen and in the PDF.
4. Comments and notes on the map with threads, sign-offs (`RightPanel.tsx` is a start).
5. The full 13-section site report (`docs/REPORT_SPEC.md`, "Next").
6. Won't, even then: 3D, legal buildability, LLM-written text.

## Hosting

- **Primary: Render, free web service, Docker.** Connect the GitHub repo, set `LOCATAN_API_KEY`
  and `DEMO_MODE`, deploy. It sleeps after 15 minutes idle (first load can take up to a minute) and
  its disk is wiped on restart: the Locatan cache starts empty, so use `DEMO_MODE=1` for the
  rehearsed plot if the live API is slow.
- **Fallback: laptop + tunnel.** `uvicorn` locally and `cloudflared tunnel --url http://localhost:8000`.

## Git, for two people

Commit small and often. Before every push: `git pull --rebase`. Artem edits `backend/`, Hugo
`frontend/`, unless agreed otherwise. `models.py` and `frontend/src/data/analysis.ts` +
`lib/api.ts` change together, announced out loud.

## Claude Code setup

1. Locatan MCP: `claude mcp add --transport http --scope user locatan https://www.locatan.com/mcp`, then `/mcp` and sign in.
2. Nothing else unless needed: every extra plugin costs context and usage.

One task per session, `/clear` between tasks; paste exact error text; do not ask Claude to
"improve" or "review everything".
