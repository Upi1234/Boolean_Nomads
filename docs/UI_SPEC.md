# UI spec

The screens as built (frontend designs: Paper file "Smart valley", pages "App shell" and
"Analysis flow"). Desktop first. Light theme, grey floating panels over a full-screen map. Status
is always shown as dot + word, never colour alone:

| Status | Word | Dot |
|---|---|---|
| good | Good | #2E9E5B |
| look | Look at | #E3A008 |
| flag | Red flag | #D64545 |
| unknown | No data | #9E9E9E |

Land cover is never judged: with data its badge reads "Not judged" (same grey), without data "No data".

Verdict chips use the fixed wording of CLAUDE.md rule 4 (the chip shortens "Meets criteria with
points to look at" to "Points to look at"). Never "buildable".

## App shell

```
+------------------------------------------------------------------------------------+
| [Dashboard] [Project tab ●] [Project tab ●] [+]                       (tab bar)     |
+------------------------------------------------------------------------------------+
| [project card]                                            [avatar  zoom %  Share]   |
|                                                                                    |
|                         MAP (full screen)                     [configure panel /    |
|                    plot outline, result layer                  detail panel]        |
|                                                                                    |
| (i)                     [ bottom toolbar ]                              [Map/Sat]   |
+------------------------------------------------------------------------------------+
```

- **Tab bar:** the Dashboard tab, then one tab per open project with its verdict dot. "+" or
  Ctrl+T opens a new project at the Start analysis card; Ctrl+W closes a tab (the project stays on
  the Dashboard); Ctrl+Tab cycles. Projects, tabs and reports are saved in the browser.
- **Dashboard** (`#/dashboard`): "Analyses", one card per project (plot outline, verdict chip),
  and "New analysis".
- **Project card** (top left, while the left column is closed): project name (rename inline,
  "Untitled analysis" at first), location line (the searched place, else the plot's coordinates)
  with the project's plots, and the left-column toggle (Ctrl+\\).
- **Top right:** Zoom menu (zoom in / out, zoom to plot, zoom to Catalonia) and Share (copies the
  page URL, "Copied"). No avatar: there are no accounts. A metric scale bar sits bottom left.
  The tab bar has no app menu: "+", the Dashboard tab and each tab's × cover it. Projects live in one browser today, so the link only reopens the
  project there (PLAN.md, Next).
- **Search:** a search bar always visible at the top centre of the map ("Search an address, town
  or cadastral reference", "/" or Ctrl+K). Clicking it opens the field in place, with recent
  searches and results below; Escape closes it. Address and place search. Public geocoders, called from the
  browser, no keys (CartoCiudad, ICGC, Photon, Nominatim, Catastro). Picking a result shows
  "Locating <place>…" while its coordinates are looked up.
- **Map:** MapLibre GL. Satellite imagery (Esri) by default; the bottom-right switch toggles the
  OpenStreetMap street map. Always 2D, top-down.
- **Coverage banner** (below the search bar): after a search outside Catalonia: "Full data is available in Catalonia.
  Elsewhere some checks may come back No data." Drawing and analysis are never blocked.

## Left column (300 px)

Project header, then two collapsible sections:

- **Reports**, one per plot, newest first. A row shows the title and the verdict dot, or
  "Generating…". Menu (⋯ or right-click): Open, Download PDF, Edit, Delete report. The selected
  report lists its result cards under it, riskiest first: status dot, title, one-line summary.
  Clicking a card shows that report on the map, opens the detail panel and its map layer; again
  closes it. When Locatan did not answer, an amber note says so above the cards.
- **Plots:** name (rename inline), drawn area "≈ 1,200 m²". Empty: "Draw a plot with Draw plot (P)
  in the toolbar". Menu: Rename, Zoom to, Change settings and re-run (the configure panel at the
  Criteria step, prefilled with the plot's last run), Re-run
  analysis, Delete. The row's details (chevron) show the drawn area, location and date, and
  "Add the plot area (listing, deed, Catastro)": area in m², your name, where from; saved at
  once on the plot's latest report and shown as "1,025 m² stated · <name>" with Remove. When it
  differs from the drawn area by more than 20% the note shows there and in the PDF header. An
  area under 20 m² is refused ("1.025" is a thousands dot, not a decimal).

## Bottom toolbar

Select (V) and Draw plot (P). Draw plot runs the analysis flow. Measure, Comment and Note come
back once they do something (rule 7; PLAN.md, Next).

## Analysis flow

1. **Start card:** "Draw plot", "Full analysis available in Catalonia · under a minute".
2. **Define your plot** (card while drawing): click the corners; the ring closes on the first
   point, a double-click or "Finish plot"; Backspace removes the last corner.
3. **Configure panel** (480 px, right, fixed height up to 600 px so the footer never moves): steps on the left (a horizontal stepper below 1280 px),
   each ticked when done. Footer: "<n> of 8 selected · under a minute", Back, Next, and on Review
   "Finish & generate" (disabled with a hint until the steps are complete and the criteria valid).
   Header: close.
   - **Plot:** area, perimeter, corners; "Redraw plot".
   - **What to analyse:** the 8 characteristic cards (title, description, source on hover),
     Select all / Clear. A new analysis starts with Terrain, Elevation, Flood, Electricity and Road
     ticked; Water & sewer and Land cover (always "No data" until the team can enter values) and
     Protected areas are off.
   - **Building intent:** house type (Single-family, Semi-detached, Small block), floors (1–3),
     approximate footprint (optional slider, 60–400 m²).
   - **Criteria:** "Your team's own thresholds for good, look at and red flag, and which results
     are deal-breakers. They are not planning or legal rules." One card per ticked characteristic:
     a Deal-breaker switch (not on Land cover) and its thresholds as number inputs, prefilled with
     the house type's defaults. A changed value is outlined and reads "Changed by the team ·
     default 12%". Errors show under the field ("Can't be lower than the good threshold (40%)").
     Water & sewer and Land cover have no thresholds and say why. "Reset to defaults" appears once
     something changed. Without a house type: "Choose the house type".
   - **Review:** plot, what to analyse, building intent, and "Criteria (the team's own, not legal
     rules)": thresholds (defaults / n changed / n to fix) and the deal-breakers. Each block has Edit.
4. **Generating:** a scan animation over the plot; the result cards resolve one by one (about
   700 ms each), the last one waits for the backend's answer. The report row says "Generating…".
5. **Results:** the cards in the left column and the verdict dot on the report, tab and plot.
6. **On the map:** a finished run opens with every result on the map (clicking the plot later does the same): the slope cells as the coloured
   base, flood and Natura 2000 cells as outlines on top (filled, they would mix with the slope
   colours), the elevation low / high labels, and a card beside the plot with one row per result
   (status dot, name, metric) and a legend. Clicking a row (or a card in the left column) shows
   only that result and opens its detail panel; clicking the plot again shows all of them, and
   once more goes back to the plain outline. The card's × or a click on the map outside the plot
   closes it. The plot shows a pointer cursor in this stage. Draw plot (toolbar) starts a new plot
   once the current one has a report; the reported plot stays in the left column.

## Detail panel (340 px, right)

Title and close. The metric in large type with its caption and status badge; "What this means
for building a house"; the rows; "Team criteria · not a planning or legal rule" with the card's
criteria line; the source line; "Show / Hide layer on the map" (only when the card has a layer).

**The team's answer** (Water & sewer, Main road access, Land cover): "Not in the open data. Ask
the town hall or check on site, then record the answer here." "Your name" (required, remembered
on this browser: answers are signed) and "Where from?" (optional), then each question as a
segmented choice (water main, sewer: At the plot / Nearby / None; access to the plot: Paved road /
Unpaved track / No road; planning class: Urban / Developable / Rural / Other). A click saves it;
the card, verdict, charts and map update with no Locatan call. A saved answer shows "Entered by
<name> · <date> · <source>" and Remove. The card rows mark it "(entered by <name>)".

## Report viewer (over the map)

- **View:** the PDF itself (see REPORT_SPEC.md, the browser's own PDF toolbar hidden), with Edit
  and Download PDF.
- **Edit** has Cancel and Save, no ×, so typed text is never dropped silently.
- **Edit:** panes for the title, introduction and notes; one per characteristic (a note under it,
  or leave it out of the PDF); Charts (slope classes, elevation of the sample points, distances;
  a chart is unavailable when its characteristic is out or the run had no data for it).
  "Analysis values are read-only."

## States that must exist

- Locatan did not answer: the cards say "No data" and the report carries "run the analysis again
  in a minute"; the run never fails silently.
- Backend down: "Couldn't reach the analysis server. Try again in a minute (Re-run analysis on
  the plot)." A failed re-run keeps the plot's earlier report and says the re-run failed.
- Outside Catalonia: the coverage banner; cards come back "No data" rather than guessed values.
- Old reports (before real data or criteria) open without figures or criteria lines, never with
  made-up ones.

## Next (not built)

- Team values for the other fields (planning limits, gas) and corrections of
  Locatan values.
- Planning and legal / Site visit text boxes.
- Projects saved on the server, so the Share link opens the same project for the whole team.
- Comments and notes on the map with threads, and sign-offs (`RightPanel.tsx` exists, not rendered).
