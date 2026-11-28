# SiteScout (working name) — Design

Team: Artem, Hugo | Hackathon: HackEPS 2026 | Track / sponsor: Locatan, "Build a real business with Locatan" (€500)
Deadline: Sun 29 Nov 2026, 11:00 | Submission: GitHub repo, description, live demo, presentation (exact format announced 3 h before the end)
Judging: no written criteria. Locatan mentor (at the event): they want something really thought through, a complete product, and a wow effect; complexity matters little. Team's reading: attractiveness to investors is the main thing.

Markers: [UNVERIFIED] = not confirmed by a real person or a real API call. [ASSUMPTION] = our guess.

## 1. The idea in one paragraph

SiteScout is a shared workspace where a team (architect, client, engineer) evaluates a piece of land together. Each project lives at a link that everyone on the team opens. Locatan gives the first draft; the team completes it. Whatever Locatan cannot cover (planning class, water and sewer connection, site visit) appears as an open item that the team fills in, and any Locatan value the team knows better can be corrected, with the team member's name and date as its source. Gaps are expected: filling them is the team's work, and the app's job is to show clearly what is still open. A user draws a plot on a 2D map, and in under a minute gets a site analysis report: terrain, natural hazards, climate, utilities and energy, and neighbourhood context, checked against the user's own criteria for the project (deal-breakers and preferences), with a clear result such as "meets 7 of 9 criteria, 1 deal-breaker failed". Every figure in the report shows its source, unit and confidence level, taken from the Locatan API, so the report can be handed to a client as is.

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

### Assumptions behind SiteScout
1. Architects and small developers do a first site analysis before a client buys or commits to a plot. [UNVERIFIED]
2. The data for it comes from many public sources and collecting it takes days. [UNVERIFIED]
3. They need to cite where each figure comes from when they report to a client. [UNVERIFIED]
4. A small studio would pay for a tool that does this in minutes. [UNVERIFIED]
5. Locatan returns enough fields for a plot in Lleida to fill a useful report. [UNVERIFIED — check with the API first]
6. Evaluating a plot is a team activity: several people look at the analysis and add to it. [UNVERIFIED — ask: "Who else looks at the site analysis, and how do you share it?"]

Fastest way to verify 1 to 4: EPS teaches the degree in Technical Architecture and Building. Ask one student or teacher: "Last time you analysed a site, what data did you collect, from where, and how long did it take?"

## 4. Define

**Problem:** Before a client commits to a plot, an architect or small developer has to judge whether the site suits the intended building. The terrain, hazard, climate, utilities and neighbourhood data they need is spread over many public sources and formats, so a first site analysis takes days or is skipped, and problems appear after money has been spent. [UNVERIFIED]

**How might we** let a small architecture studio produce a trustworthy first site analysis in minutes instead of days?

### Persona [UNVERIFIED — not based on an interview yet]
- **Marta, 34**, architect at a three-person studio in Lleida.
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
| **2D map + site analysis report for a building plot** | **Chosen:** clear paying user, matches Locatan's "real estate planning" direction, shows source and confidence on screen, buildable in the time |

Known competitor: Autodesk Forma Site Design (site planning, 3D massing, environmental analysis). Our difference: every figure cited with source and confidence, local Catalan data, instant and cheap for small studios.

## 6. MVP

### User stories and specs
| # | User story | Done when | Functional spec | Class and why |
|---|---|---|---|---|
| 1 | As an architect, I want to draw my plot on a map so that the analysis covers exactly my site | A polygon is on the map and its area in m² is shown | Map with a polygon drawing tool and area calculation | Core: without a plot there is nothing to analyse |
| 2 | As an architect, I want a site analysis report in under a minute so that I skip days of data collection | A report with fixed sections and a short verdict appears after clicking Analyse | Fetch Locatan fields for the plot; an LLM fills a fixed report template from that data only | Core: this is the product |
| 3 | As an architect, I want to see the source, unit and confidence of every figure so that I can cite it to a client | Clicking any number shows where it came from | Each value in the report carries its Locatan citation; shown on click or in a sources table | Core: this is the differentiator and Locatan's own selling point |
| 4 | As an architect, I want to set my own criteria for the project so that the verdict reflects what matters for this building | Editing a rule (for example the maximum slope) and re-running changes that line from green to red | A preset list of 6 to 8 editable rules; each rule is checked in code against the plot data and shown as green, amber, red or unknown | Core: this is how the tool answers "is it worth building on?" |
| 7 | As a team member, I want to open the project from a link so that we all look at the same plot, criteria and data | Opening the link in a second browser shows the same project | Each project is saved on the server under an ID; the URL contains the ID; no accounts, no live sync | Core: this is what makes it a team platform |
| 8 | As a team member, I want to fill in and correct what the data cannot cover so that the report becomes complete over time | Entering "water: at the plot" on a "No data" row turns it from grey to green; the row shows my name and the date as its source; it is still there after a reload | Any field can take a team value (number or choice, plus a note), saved with the project and used by the checks; free-text boxes for "Planning and legal" and "Site visit" | Core: the data will always have gaps, and the team completing them is how a project gets finished |
| 6 | As an architect, I want to start from a preset for my building type so that setup takes seconds | Choosing "warehouse" loads a different rule list | Presets for house, apartment block and warehouse | Extra: one preset is enough for the demo |
| 5 | As an architect, I want to export the report so that I can send it to my client | A PDF downloads | Print-to-PDF layout of the report | Extra: improves the hand-over, not needed to prove the idea |

### How the verdict works
The user defines what a good plot is; the tool measures the plot against it. We do not claim to know better than the architect.

- **Rule:** a Locatan field, a condition and a type. Example: `slope_pct <= 10`, deal-breaker.
- **Deal-breaker:** if it fails, the plot fails. **Preference:** counts towards the score.
- **Comparison is done in plain Python, not by the LLM**, so the same plot always gets the same result and every line can be traced.
- **The LLM has two jobs only:** writing the conclusion from the pass and fail list (no numbers of its own), and, as a Could, turning requirements typed in plain language into rules.
- **Missing data is "unknown", never a pass, until the team fills it in.** Locatan returns empty values when it has no data; some fields (water, sewer, planning class) are always empty in Catalonia. An unknown line is an open item for the team, not a failure of the tool. Once a team member enters a value, the rule is checked against it, and the line cites that person and date.
- **Team values never overwrite Locatan data.** The Locatan value stays stored and visible next to the team's correction; removing the correction brings it back.
- **Only measurable criteria are offered:** the list of possible rules is built from Locatan's field catalogue plus the short list of team fields (planning class, water, sewer, gas, road access, maximum height, setback).
- **Output:** a checklist, one line per rule: measured value, the user's condition, colour mark, source. Summary on top: "Meets 7 of 9 criteria, 1 deal-breaker failed: flood risk".

### Report sections (final list depends on what Locatan returns) [UNVERIFIED]
0. Criteria checklist and summary (see above)
1. Plot summary: location, area, jurisdiction
2. Terrain: elevation, slope
3. Natural hazards: flood, fire and others available
4. Climate
5. Utilities and energy: nearest infrastructure
6. Neighbourhood: amenities, demographics, market context
7. Verdict: three strengths, three risks, what to check next
8. Sources table

The report must not claim that building is legally allowed. Locatan's parcel and permit tools cover France only, so zoning comes from the team: they enter the planning class and limits they got from the ajuntament, and the report shows them as team-entered. Even then the report does not say building is allowed.

### Technical specs
- **Backend:** Python, FastAPI. One endpoint receives the polygon, calls Locatan, returns data plus report.
- **Locatan:** REST API. Fetch, Geocode, field discovery, coverage checks and straight-line proximity are free; area Search €0.05 per page; Enrich €0.25 per parcel; driving proximity €0.02. Welcome credit: €10.
- **Sampling:** fetch at the polygon centre plus a few points inside it; aggregate (min, max, mean) where it makes sense.
- **Frontend:** one HTML page, Leaflet with a draw plugin, report panel beside the map.
- **Report model:** Gemini API with a free AI Studio key (Claude Pro plans do not include API access). The prompt gives the model only the fetched values and tells it not to add numbers of its own.
- **Storage:** one SQLite file (or JSON files) holding each project: polygon, rules, fetched data, report text, team notes.
- **Demo safety:** cache the Locatan response for the rehearsed plot so the demo works without network.
- **Coverage:** Catalonia only for the MVP; data depth is best there. Other countries are the expansion story.
- **Keys:** in a `.env` file, never committed.

### MoSCoW
| Must (about 13.5 h) | Should (about 4.5 h) |
|---|---|
| **Map and draw**: story 1, core, ~2 h. *Why:* entry point of the demo | **Two more presets**: story 6, extra, ~1.5 h. *Why:* shows the tool adapts to the project |
| **Criteria and verdict**: story 4, core, ~2 h. One preset with 6 to 8 editable rules, Python comparison, checklist view. *Why:* answers "is it worth building on?" | |
| **Locatan data for the plot**: core, ~3 h. *Why:* the sponsor's API is the heart of the product | **PDF export**: story 5, extra, ~1 h. *Why:* makes it feel like a finished product |
| **Report writer**: story 2, core, ~2 h. *Why:* the output the user pays for | **Hazard overlay on the map**: extra, ~2 h. *Why:* visual wow |
| **Sources on every figure**: story 3, core, ~1.5 h. *Why:* the differentiator | |
| **Rehearsed demo plot with cached fallback**: ~1 h. *Why:* the demo must not fail | |
| **Shared project link**: story 7, core, ~1.5 h. *Why:* the team story, without accounts | |
| **Team values and editable sections**: story 8, core, ~1.5 h. *Why:* the team completes and corrects what the data cannot | |
| **Could** | **Won't (this hackathon)** |
| Comments on each criterion line | Real-time editing, live cursors, permissions |
| Compare two plots side by side | 3D view and building models |
| Follow-up questions in a chat | Legal buildability and zoning |
| Type requirements in plain language; the LLM turns them into rules | |
| Spoken summary (ElevenLabs) | Anywhere outside Catalonia |
| Deploy on Vultr | User accounts and payments |

Must total: about 13.5 h of roughly 22 person-hours of building time left (as of Sat 17:30). This is well above the 40% guideline. Do not start any Should until the full demo path works. If you are behind at 02:00, cut in this order: correcting values Locatan did return (keep filling empty ones), editable text sections, shared link, sources on click (keep the sources table).

### Demo path
1. Marta opens the map, centred on Lleida.
2. She draws a plot on the edge of the city. The area appears.
3. She picks the "apartment block" preset and tightens one rule.
4. She clicks Analyse. Within a minute the checklist and report appear beside the map: "Meets 7 of 9 criteria, 1 deal-breaker failed".
5. She clicks the failed flood line and sees its source, unit and confidence.
6. She sees "Water connection · No data · Add value", picks "at the plot" and adds the note "seen on site". The line turns green and reads "Entered by Marta". In "Planning and legal" she types: "Check zoning at the ajuntament".
7. She copies the project link. It opens in a second browser as her client, showing the same plot, checklist and note.

## 7. Business proposal (draft) [ASSUMPTION]
- **Customer:** small architecture studios and small developers in Catalonia first.
- **Model:** monthly subscription per team seat; students free.
- **Costs:** most Locatan calls behind a report are free, so the cost per report is close to the LLM call.
- **Expansion:** France next (Locatan has parcels and permits there), then other countries as Locatan's coverage grows.
- **Why now:** verifiable, cited location data is newly available through one API.

## 8. Concept check
Done with the Locatan mentor (Sat, about 17:00). Feedback: the idea is great; the open point was how we decide whether a plot is worth building on. Addressed by the user-defined criteria and code-based comparison in section 6. Still open: confirmation of the problem from an architect or building student.

## 9. Pitch seed
- Problem: a first site analysis takes days of collecting data from many sources.
- Evidence we have: the mentor's brief, and our own interviews that made us drop the renter idea. Evidence still needed: one architect or building student confirming the problem.
- Line: "Draw the plot, get the report, every number cited."
- Honesty as a feature: the report shows exactly what the data does not know, and the team closes those gaps in the same document.
