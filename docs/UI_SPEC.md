# UI spec (from docs/sketch.png)

Desktop only, min width 1280px. Light theme, white panels, 1px grey borders, system/Inter
font, one accent blue (#2563EB). Status colours: green #16A34A, amber #D97706, red #DC2626,
grey #9CA3AF. Status is always shown as dot + word, never colour alone.

## Workspace `/p/:id`: three columns under a top bar

```
+--------------------------------------------------------------------------------+
| logo  Projects / Plot name   [ verdict pill ]   [Map | Report]   names  [Share] |
+--------------+----------------------------------------------+------------------+
| Site checks  |                                              | Discussion       |
|  check rows  |                 MAP                          |  selected thread |
|--------------|        polygon + area badge                  |  or list of all  |
| Criteria     |        note and comment pins                 |------------------|
|  (edit)      |                                              | Team sections    |
|--------------|                                              |  Planning/legal  |
| Map layers   |        [ bottom toolbar ]                    |  Site visit      |
+--------------+----------------------------------------------+------------------+
   280px                     flexible                               320px
```

### Top bar
- Breadcrumb "Projects / <name>", name editable inline.
- Verdict pill, text from the fixed list in CLAUDE.md rule 4. The sketch says "Buildable with
  conditions": do NOT use that wording.
- Tabs Map | Report (Report goes to `/p/:id/report`).
- Share: copies the project URL, shows "Link copied".
- No accounts. First visit asks "Your name?" once and stores it in localStorage; it is used
  as author on notes and comments and shown as an initial in a circle.

### Left: Site checks (the criteria checklist)
- Header "Site checks", "<n> checks, updated <time>", and an Analyse / Re-run button.
- One row per Check, as in the sketch: status dot, label, status word on the right
  (pass = "Good", preference fail = "Look at", deal-breaker fail = "Red flag", unknown = "No data"),
  second line = measured value in words, third line in small grey = source and vintage.
- Click a row: it highlights and a popover shows value, unit, condition, source link, confidence.
- Every row can take a team value. A "No data" row shows "Add value" inline; any other row has
  "Edit value" in its popover. The input matches the field (number with unit, or a choice list),
  plus an optional note ("where did this come from?"). Saving calls `PUT /api/projects/{id}/values/{key}`,
  the row re-checks at once without refetching, and its source line reads
  "Entered by <name> · <date>" with a small "Team" tag. If it replaced a Locatan value, the popover
  shows that value and its source, and a "Remove team value" button that brings it back.
- Header count includes open items: "<n> checks · <k> to fill in". Open items are a normal state
  of a project, not an error: grey, never red.
- "Edit criteria" opens the rule list: per rule a threshold input, a deal-breaker/preference
  toggle and an on/off switch. Preset dropdown on top. Saving re-runs the checks locally in the
  backend without refetching Locatan.

### Left: Map layers
- Toggles: Satellite (PNOA orthophoto WMS), Slope (our coloured sample cells inside the plot,
  with the 4-band legend from the sketch and an opacity slider), Flood zones (public WMS, only
  if verified in Phase 4). A toggle whose layer is not built is not rendered.

### Centre: map
- Leaflet. Base: OpenStreetMap tiles; Satellite toggle swaps to PNOA.
- Polygon in accent blue with draggable vertices while editing; area badge at the centroid ("1,043 m2").
- Pins: yellow sticky note (text + author) and comment bubble (initial + reply count).
- Bottom centre floating toolbar. Only these tools: Select (V), Draw plot (D), Note (N), Comment (C).
  Photo, Doc, Measure, House, Actions and the 3D button from the sketch are NOT built.
- Scale bar bottom left, zoom buttons top right.

### Right: Discussion + team sections
- Comment selected: its thread (author, time, text), reply box, Resolve button.
  Nothing selected: list of all notes and comments, newest first.
- No @mentions, no attachments, no live sync. The panel refetches the project every 15 s and on focus.
- Below: "Planning and legal" and "Site visit", same data as report sections 2 and 11.
  Planning and legal holds the team values of section 2 (planning class, permitted use, maximum
  height, setback) above its textarea. Both textareas have a Save state.
- Sign-off chips and Go / No-go buttons from the sketch are a Could item. Do not build unless PLAN.md says so.

## Landing `/`
Generic map, not tied to any city. Opens on all of Catalonia (centre 41.8, 1.6, zoom 8).
A centred card holds: address search box (calls `/api/geocode`, flies to the result at zoom 17),
project name input, and a "Draw your plot" button that is enabled from zoom 15 upwards
("Zoom in to draw" below that). After the polygon closes: POST /api/projects, go to `/p/:id`.
Also a link "Open the demo project". The same search box sits top left on the workspace map.

## States that must exist
- Analysing: skeleton rows in Site checks, "Fetching data for 12 sample points...", under a minute.
- Locatan error or out of coverage: banner with the reason and a Retry button; checks show
  "No data · Add value", so the team can still complete the project by hand.
- Empty project (no analysis yet): Site checks shows the preset rules in grey with an Analyse button.
