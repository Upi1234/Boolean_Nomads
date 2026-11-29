# Smart Valley — Design

Team: Artem, Hugo | Hackathon: HackEPS 2026 | Track / sponsor: Locatan, "Build a real business with Locatan" (€500)
Deadline: Sun 29 Nov 2026, 11:00 | Submission: GitHub repo, description, demo, presentation (exact format announced 3 h before the end). We demo locally on our laptop.
Judging: no written criteria. Locatan mentor (at the event): they want something really thought through, a complete product, and a wow effect; complexity matters little. Team's reading: attractiveness to investors is the main thing.

Markers: [UNVERIFIED] = not confirmed by a real person or a real API call. [ASSUMPTION] = our guess.
(Working name during the night: SiteScout. The product is Smart Valley.)

## 1. The idea in one paragraph

Smart Valley is a workspace where a team (architect, client, engineer) evaluates a piece of land. A user draws a plot on a 2D map, picks what to analyse (terrain, elevation, flood, electricity, water and sewer, main road access, land cover, protected areas), the building type, and the team's own criteria: what counts as good, what to look at, what is a red flag, and which results are deal-breakers. In under a minute each characteristic comes back as a card with a clear status, a plain-language meaning and its source, and the plot gets a verdict such as "Deal-breaker failed · deal-breaker: Flood risk". The result opens as a report the team can annotate and download as a PDF for the client. Every figure shows where it came from, taken from the Locatan API. Whatever Locatan cannot cover (planning class, water and sewer connection, site visit) is shown as an open item, never guessed: gaps are expected, and filling them is the team's work.

## 2. Challenge

AI agents often need information about the physical world to make decisions, but European geographic data is scattered across different organisations, sources and formats. Locatan provides an API that gives verifiable data about any location in the EU and Norway, with each value's source, unit and confidence level. The challenge: build a real business proposal using the Locatan APIs.

Example directions given by Locatan: real estate planning; insurance; home searching; siting solar installations or data centres; property financing and valuation.

## 3. Empathize

### What we tested first (rent search) and dropped
We first explored a tool that helps renters judge an area. We asked other participants at the event (count and names not recorded).
- Finding: people do not look at the area during the search. They try to find anything at all, and there is nothing available.
- Conclusion: for renters the problem is supply, not information. Better area data would not change their decision, so they would not pay for it. We dropped this direction.

### Locatan mentor
- Wants a thought-through, complete product with a wow effect.
- Does not weigh technical complexity much.
- Consequence for us: no heavy 3D; one user, one decision, one finished output.
- Second talk, after hearing the pitch: said the idea is great, and asked how we decide whether a plot is worth building on. Our answer is section 6, "How the verdict works".

### Assumptions behind Smart Valley
1. Architects and small developers do a first site analysis before a client buys or commits to a plot. [UNVERIFIED]
2. The data for it comes from many public sources and collecting it takes days. [UNVERIFIED]
3. They need to cite where each figure comes from when they report to a client. [UNVERIFIED]
4. A small studio would pay for a tool that does this in minutes. [UNVERIFIED]
5. Locatan returns enough fields for a plot in Catalonia to fill a useful report. Checked for Lleida and Vallvidrera (`docs/locatan-fields.md`); water, sewer and planning class are never returned.
6. Evaluating a plot is a team activity: several people look at the analysis and add to it. [UNVERIFIED — ask: "Who else looks at the site analysis, and how do you share it?"]

Fastest way to verify 1 to 4: EPS teaches the degree in Technical Architecture and Building. Ask one student or teacher: "Last time you analysed a site, what data did you collect, from where, and how long did it take?"

## 4. Define

**Problem:** Before a client commits to a plot, an architect or small developer has to judge whether the site suits the intended building. The terrain, hazard, utilities and surroundings data they need is spread over many public sources and formats, so a first site analysis takes days or is skipped, and problems appear after money has been spent. [UNVERIFIED]

**How might we** let a small architecture studio produce a trustworthy first site analysis in minutes instead of days?

### Persona [UNVERIFIED — not based on an interview yet]
- **Marta, 34**, architect at a three-person studio in Catalonia.
- **Bio:** Studied in Catalonia, worked for a larger firm, then co-founded a small studio. Most projects are houses and small apartment blocks for private clients and small developers. Clients often ask her opinion on a plot before buying it.
- **Goals:** answer "is this plot worth it?" quickly; look professional in front of the client; avoid surprises after the purchase.
- **Frustrations:** hours on different public websites and map viewers; data in different formats; nothing she can paste into a report with a clear source.
- **Personality:** careful, practical, sceptical of numbers without a source.
- **Technology:** CAD and BIM daily, public map viewers, comfortable with web tools; not a GIS specialist.
- **Typical phrase:** "Where does this number come from?" (invented, replace with a real quote after an interview)

## 5. Ideas considered

| Idea | Why kept or dropped |
|---|---|
| Area information for renters | Dropped: interviews showed the problem is supply, not information |
| Location choice for a new small business | Considered; team preferred the building-site direction |
| 3D area viewer with building models | Dropped: high build risk, and the mentor does not value complexity |
| General chat that picks Locatan endpoints | Dropped as the product: Locatan already offers an "ask" tool and a managed agent, and it has no specific customer |
| **2D map + site analysis for a building plot** | **Chosen:** clear paying user, matches Locatan's "real estate planning" direction, shows sources on screen, buildable in the time |

Known competitor: Autodesk Forma Site Design (site planning, 3D massing, environmental analysis). Our difference: every figure cited with its source, local Catalan data, the team's own criteria, instant and cheap for small studios.

## 6. MVP

### User stories and status
| # | User story | Done when | Status |
|---|---|---|---|
| 1 | As an architect, I want to draw my plot on a map so that the analysis covers exactly my site | A polygon is on the map with its area | Built |
| 2 | As an architect, I want a site analysis in under a minute so that I skip days of data collection | Cards with a status and a verdict appear after "Finish & generate" | Built: 8 characteristics, under a minute |
| 3 | As an architect, I want to see the source of every figure so that I can cite it to a client | Every card and PDF section shows its source and vintage | Built |
| 4 | As an architect, I want to set my own criteria so that the verdict reflects what matters for this building | Changing a threshold or a deal-breaker and re-running changes the card and the verdict | Built: the Criteria step |
| 5 | As an architect, I want to export the report so that I can send it to my client | A PDF downloads | Built: with the team's title, introduction, notes and charts |
| 6 | As an architect, I want to start from defaults for my building type so that setup takes seconds | Picking a house type prefills the criteria | Built: single-family, semi-detached, small block |
| 7 | As a team member, I want to open the project from a link so that we all look at the same plot | Opening the link in a second browser shows the same project | Next: projects live in one browser today |
| 8 | As a team member, I want to fill in and correct what the data cannot cover so that the analysis becomes complete over time | Entering "water: at the plot" turns the card from No data to a status that cites my name and the date | Built: water and sewer, access to the plot and planning class, in the detail panel |

### How the verdict works
The team defines what a good plot is; the tool measures the plot against it. We do not claim to know better than the architect.

- **Characteristics, not raw fields.** Each of the 8 characteristics reads its Locatan fields at up to 24 points inside the plot or at its centre, and gets one status: good, look at, red flag, or no data.
- **The team's criteria.** Each characteristic is judged by thresholds (for example "good up to a median slope of 12%, red flag above 30%"), prefilled for the building type and editable by the team. The team also picks which characteristics are deal-breakers (default: terrain, flood, protected areas).
- **Code decides, and code writes.** Statuses, the verdict and every sentence come from plain Python templates, so the same plot always gets the same result and every line can be traced. There is no LLM in the product.
- **Verdict:** a red flag on a deal-breaker is "Deal-breaker failed"; a deal-breaker without data is "Not enough data"; otherwise "Meets criteria with points to look at" or "Meets all criteria".
- **Missing data is "no data", never a pass, until the team fills it in.** Some fields (water, sewer, planning class) are always empty in Catalonia. An open item is the team's to complete, not a failure of the tool.
- **Team values never overwrite Locatan data** (Next in the UI). The Locatan value stays stored and visible next to the team's correction; removing the correction brings it back.
- The criteria line under each card says exactly what it was judged by and marks what the team changed. The report says the criteria are the team's own, not planning or legal rules.

The app never claims that building is legally allowed. Locatan's parcel and permit tools cover France only, so zoning comes from the team, and even then nothing says building is allowed.

### Technical specs
- **Backend:** Python, FastAPI. Creates a project for the drawn plot, stores the team's criteria, fetches Locatan for what the ticked cards need, returns cards, verdict, area and charts. SQLite for projects and the Locatan cache.
- **Locatan:** REST API, free calls only (fetch and fetch batch). Paid calls (Enrich, Search, driving proximity) are not used.
- **Sampling:** a regular grid of up to 24 points inside the polygon (one batch call), plus the centre point.
- **Frontend:** React, MapLibre GL, zustand. Projects, tabs and reports are kept in the browser; the PDF is built in the browser.
- **No LLM:** all text is template text written by code.
- **Demo safety:** every Locatan answer is cached; `DEMO_MODE=1` serves saved answers with no network.
- **Coverage:** analysis in Catalonia; the map works everywhere and says when a place is outside coverage.
- **Keys:** the Locatan key only, in `backend/.env`, never committed, never sent to the browser.

### MoSCoW
| Must | Should |
|---|---|
| Map, search and draw — **built** | Team values in the UI — **built** for the card fields |
| Locatan data for the plot, 8 characteristics — **built** | Projects on the server, shared by link — **next** |
| Criteria and verdict — **built** | Planning and legal / site visit boxes — **next** |
| Sources on every figure — **built** | |
| Report and PDF export — **built** | |
| Rehearsed demo plot with offline fallback — **built** (Vallvidrera plot in the fixtures) | |
| **Could** | **Won't (this hackathon)** |
| Comments and notes on the map, sign-offs | Real-time editing, live cursors, permissions |
| Measure tools (distance, area, elevation profile) | 3D view and building models |
| Compare two plots side by side | Legal buildability and zoning |
| The full 13-section site report (`docs/REPORT_SPEC.md`) | User accounts and payments |
| | Any LLM-written text |

### Demo path
The Lleida plot by Carrer de Ferran el Catòlic (a flat field by a park, about 2,500 m² drawn).
Every step below was checked on it, also offline with `DEMO_MODE=1`.

1. **Draw.** Marta searches "Lleida" in the bar at the top, zooms to the field and clicks Draw
   plot; the card shows the drawn area and the plot's coordinates.
2. **Configure.** Terrain, Elevation, Flood, Electricity and Main road are ticked; she also ticks
   Water & sewer. Single-family, 2 floors. Criteria shows her team's thresholds, prefilled.
3. **Results.** "Finish & generate": in under a minute every result appears on the plot (slope
   cells and a card listing all eight). Six are Good; Water & sewer is No data, so the verdict is
   "Meets criteria with points to look at". Line: "No data is never a pass."
4. **One result.** She clicks Main road access: 513 m to the nearest main road, its source, and
   the criteria it was judged by. Line: "Every number cited."
5. **The team closes the gap.** In Water & sewer she signs with her name, notes "Phone call with
   the town hall", and answers water and sewer "At the plot". The card turns Good, marked
   "entered by Marta", and the verdict turns "Meets all criteria".
6. **Their own criteria.** From the plot's ⋯ menu, "Change settings and re-run": she makes
   Electricity a deal-breaker with a red flag above 900 m and generates again: the substation is about 950 m away, so the verdict turns "Deal-breaker failed". The
   team's answers are kept. Line: "The team decides what a good plot is, not us, and not the law."
7. **Hand-over.** She opens the report, adds an introduction and downloads the PDF: verdict, the
   team's deal-breakers, every section with its source and criteria, charts.

Backup plot: Vallvidrera (Barcelona), steep (median slope about 42%), "Deal-breaker failed" on
terrain with the default criteria.

## 7. Business proposal (draft) [ASSUMPTION]
- **Customer:** small architecture studios and small developers in Catalonia first.
- **Model:** monthly subscription per team seat; students free.
- **Costs:** the Locatan calls behind a report are free and cached, so a report costs close to nothing to produce.
- **Expansion:** France next (Locatan has parcels and permits there), then other countries as Locatan's coverage grows.
- **Why now:** verifiable, cited location data is newly available through one API.

## 8. Concept check
Done with the Locatan mentor (Sat, about 17:00). Feedback: the idea is great; the open point was how we decide whether a plot is worth building on. Addressed by the team's own criteria and code-based statuses in section 6. Still open: confirmation of the problem from an architect or building student.

## 9. Pitch seed
- Problem: a first site analysis takes days of collecting data from many sources.
- Evidence we have: the mentor's brief, and our own interviews that made us drop the renter idea. Evidence still needed: one architect or building student confirming the problem.
- Line: "Draw the plot, set your criteria, get the report, every number cited."
- Honesty as a feature: the report shows exactly what the data does not know, and the criteria are visibly the team's own, not the law's.
