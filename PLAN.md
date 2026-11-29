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

## Open issues

1. **Share** copies a link that only reopens the project in the same browser. Fine for the demo
   if nobody opens it elsewhere; say so if asked.
2. **Water & sewer and Land cover are always "No data"** (no screen for team values yet, and land
   cover is never judged). With both ticked, the best verdict is "Meets criteria with points to
   look at". Explain it in the pitch ("the open items are the team's to close"), or untick them
   for the demo.
3. **An uncached plot takes about 30 s** (the UI says about 20). Run the demo plot once on the
   deployed app before presenting, or use `DEMO_MODE=1`.

## Before the freeze (in this order)

1. Run the demo path from DESIGN.md twice: live, and with `DEMO_MODE=1`.
2. Build the Docker image, deploy (see Hosting), run the demo path on the public URL, and add the
   URL and a screenshot to the README.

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
