# Results and report spec

What one analysis run produces: a result card per characteristic, a verdict, three charts, and the
report document (PDF). Everything here is computed by code from Locatan measurements, the sample
points and the team's own values and criteria. No text is written by a model.

## How a real site analysis is organised

Architectural site analyses cover the same families of information regardless of author:
location and legal description, physical features (topography, hydrology, soil), climate,
access and circulation, utilities, surrounding context, sensory factors (views, noise),
regulations, and a closing synthesis of constraints and opportunities. Part comes from desk
research, part only from a site visit. Smart Valley fills the desk-research part from Locatan as
a first draft. The team completes the rest: it fills what Locatan leaves empty and corrects what
it knows better. Empty fields are expected; each one is an open item, not an error.

## The eight characteristics

Built in `backend/app/characteristics.py`. **S** = read at every sample point inside the plot,
**C** = read once at the plot's centre. Thresholds are the team's criteria (next section); the
names in `code` are `criteria.THRESHOLDS` keys.

| Card | Locatan fields | Status |
|---|---|---|
| Terrain & slope | `slope_deg` S (shown in %: tan(deg) × 100), `aspect_cardinal` S | Red flag when the median slope is above `terrain.flag_above_pct`, or when more than half of the points are steeper than `terrain.steep_pct`. Good when the median is at most `terrain.good_max_pct` and no point is steep. Otherwise look at. A slope entered by the team replaces the points |
| Elevation | `elevation_m` S | Height difference (highest − lowest point) against `elevation.good_max_m` / `elevation.flag_above_m` |
| Flood risk | `within_floodplain_jrc` S, `flood_zone` S (MITECO), flood depths S, `flood_cell_distance_100y_jrc_m` S, `water_distance_m` S | Red flag when any point is in the JRC floodplain or a MITECO zone. Look at when dry but flooded ground is within `flood.near_m` (the map is searched up to about 550 m). Otherwise good. A team correction wins over the maps |
| Electricity supply | `nearest_substation_distance_m` C, `nearest_hv_line_*` C, `grid_capacity_*` C (CNMC, informative only) | Substation distance against `electricity.good_max_m` / `electricity.flag_above_m` |
| Water & sewer | none: team values `team.water_connection`, `team.sewer_connection` | At the plot = good, nearby = look at, none = red flag; the worse of the two. Unknown until both are entered |
| Main road access | `nearest_major_road_distance_m` C + `_name`, rail and airport distances C; team value `team.road_access` | The worse of: main-road distance against `road.good_max_m` / `road.flag_above_m`, and the team's access (paved good, unpaved look at, none red flag) |
| Land cover | `land_cover_class` S, `land_use_class` S; team value `team.planning_class` | Always unknown: what covers the land is information, not a pass or a fail (rule 4). Shows the planning class when the team entered it |
| Protected areas | `intersects_natura2000` S, `nearest_natura2000_*` C | Red flag when any point is inside a Natura 2000 site. Look at when a site is within `protected.near_m`. Otherwise good |

Every card has: `status`, `summary` (one line for the list), `metric` + `metricCaption` (the big
figure), `meaning` (what it means for building), `rows` (label, value), `sourceLine` (sources and
vintages), the `measurements` behind it, an optional map `layer` (cells coloured from the sample
points, or labels), and `criteria`: the criteria it was judged by, in words.

A card with no data says so ("No data for the drawn area"); when Locatan did not answer at all it
says "Locatan did not answer" and the run carries an `error` ("run the analysis again in a minute").

## The team's criteria

`backend/app/criteria.py`. The thresholds that turn measurements into a status, and which
characteristics are deal-breakers. They are the team's own criteria for its decision, never
planning or legal rules, and the UI says so wherever they appear.

| Key | What | single-family / semi-detached | small block |
|---|---|---|---|
| `terrain.good_max_pct` | good up to, median slope | 12% | 10% |
| `terrain.flag_above_pct` | red flag above, median slope | 30% | 25% |
| `terrain.steep_pct` | a sample point counts as steep above | 25% | 25% |
| `elevation.good_max_m` | good up to, height difference | 10 m | 8 m |
| `elevation.flag_above_m` | red flag above, height difference | 30 m | 25 m |
| `flood.near_m` | look at when flooded ground is within (max 550) | 200 m | 200 m |
| `electricity.good_max_m` | good up to, nearest substation | 2 km | 1.5 km |
| `electricity.flag_above_m` | red flag above, nearest substation | 10 km | 8 km |
| `road.good_max_m` | good up to, nearest main road | 5 km | 3 km |
| `road.flag_above_m` | red flag above, nearest main road | 15 km | 10 km |
| `protected.near_m` | look at when a Natura 2000 site is within | 500 m | 500 m |

(`house`, `extension` and `agricultural` keep their own defaults for saved projects.)

- A project stores only the team's changes (`Project.criteria`). A threshold set back to its
  default, or to `null`, is no change.
- Refused (HTTP 422, nothing saved): unknown key, value outside its range, a red-flag threshold
  lower than its good threshold, `land` as a deal-breaker. A change that is valid for one building
  type can be refused for another (28% good is fine for a house, not for a small block).
- Default deal-breakers: terrain, flood, protected areas.
- The card's criteria line uses the values actually used and marks the team's changes, e.g.
  "Judged for a single-family house: good up to a median slope of 12%; red flag above 30% or when
  most sample points are over 25%. A deal-breaker for the team."
- `PUT /api/projects/{id}/criteria` re-runs the cards, the verdict and the charts on the stored
  data, with no Locatan call.

## Verdict

`characteristics.verdict`, fixed wording (CLAUDE.md rule 4), over exactly the cards of the run:

| Level | When |
|---|---|
| Not enough data | every card is unknown, or a deal-breaker card is unknown (and none failed) |
| Deal-breaker failed | a deal-breaker card is a red flag |
| Meets criteria with points to look at | any card is look at, red flag (not a deal-breaker) or unknown |
| Meets all criteria | every card is good |

The summary counts them: "3 good · 1 to look at · 2 red flags · 2 no data · deal-breaker: Elevation".

## Charts

From the sample points and cited measurements only; a chart without data is not drawn.

- **Slope classes:** share of sample points in 0–8%, 8–15%, 15–25%, >25% (shares add up to 100).
- **Elevation of the sample points:** one dot per point, placed by its distance along the line
  from the lowest to the highest point (no line through them: the points are scattered).
- **Distances:** substation, high-voltage line, main road, railway line, river or lake, straight
  line, square-root scale.

## The report document (PDF)

Built in the browser: `frontend/src/data/reportData.ts` (the data, only from what the report
already holds), `components/report/pdf.tsx` (the document) and `components/report/strings.ts`
(every fixed string, English, ready for translation). Card text (summary, metric, rows, meaning,
criteria, source line) comes from the backend unchanged. The PDF adds no sentence about the
plot: its own text is labels, captions, the glossary and the disclaimer.

**Look.** A sober technical document. A4 portrait, margins 22 mm top and bottom, 20 mm left and
right, one column. IBM Plex Sans (Regular, Medium, SemiBold, Italic) for text and IBM Plex Mono for
coordinates and the report ID, served from `frontend/public/fonts` (SIL Open Font License, file
alongside) and embedded in the PDF. Body 9.5 pt, tables 8.5 pt, captions, header and footer
7.5 pt, section headings 14 pt, subsections 10.5 pt, cover title 22 pt. Text #111111, secondary
#555555, hairlines #CFCFCF at 0.5 pt, table header fill #F4F4F4 (the only fill). No pills, tinted
boxes, rounded corners or badges. The only colour is a 5 pt square before a status word: Good
#2E7D4F, Look at #B7791F, Red flag #B23A3A, No data / Not judged #8C8C8C. The verdict gets the
same square (Meets all criteria green, with points to look at amber, Deal-breaker failed red, Not
enough data / Not analysed grey). Every status stays readable in greyscale from its word. Charts
are grey: 0.5 pt axes, axis titles with units, gridlines #E6E6E6, slope classes as a grey ramp.

**Every page but the cover** has a header (report title left, "Preliminary site assessment"
right, rule under it). **Every page** has a footer: "Preliminary desk assessment — not a
substitute for a topographic survey or geotechnical study." left, "Page X of Y" right.

**Cover** (its own page): "PRELIMINARY SITE ASSESSMENT", the title, project and plot name; a key-data
table: location, centre of the drawn outline (WGS84, "computed from the outline drawn on the
map"), area ("1,025 m² stated · ≈ 3,800 m² drawn"; the drawn area is never called plot area),
perimeter of the drawn outline, elevation range of the sample points (only when the elevation
chart is in the report, with its source), building type (when set), report date, report ID. Then
the map snapshot (Figure 1, imagery credited), or "Map snapshot not available".

**1 Summary:** the verdict (square, fixed label, its counts); the criteria note (the team's
deal-breakers, whether thresholds were changed, "the team's own criteria, not planning or legal
rules"); a "Note:" paragraph when Locatan did not answer or the drawn and stated areas disagree;
the team's introduction; Table 1, results by characteristic (characteristic, result, status,
source); **Points to check**, a numbered list of every shown Red flag, Look at and No data
characteristic, in that order: "<title> (deal-breaker): <status>. <its summary>". Not judged is
not listed. Left out when empty.

**2, 3, … one section per shown characteristic**, in report order: heading and status; n.1 Result
(the metric, its caption, the card's rows as a table); n.2 What it means; n.3 Criteria ("Team
criteria, not a planning or legal rule"), left out when the card has no criteria sentence (older
reports), and the following subsections numbered on; Source (the card's source line, plus
"(estimate, check on site)" when the figures are modelled or unconfirmed); Team note when there
is one. Figures sit in their section: slope classes in Terrain, the elevation chart in Elevation,
the distances chart in the first of Electricity, Flood risk, Main road access shown.

**After the sections:** Building intent (when set), Notes and the open comments on the plot.
**Annex A. Sources:** one row per distinct source of the `ok` measurements behind the shown cards:
source, vintage, licence, URL, only as the measurement carries them (a team value cites "Entered
by <author>" and its date). **Annex B. Glossary:** Good, Look at, Red flag, No data, Not judged,
deal-breaker, sample point, drawn outline, team value. **Annex C. Disclaimer:** the footer text,
plus "It does not replace official planning information."

Tables and figures are numbered in document order, table captions above, figure captions below
(with the chart's own source). A table stays with its caption and a figure with its caption; a
heading never ends a page alone; a long table breaks only between rows.

In the viewer's Edit mode the team can change the title, introduction and notes, add a note under
each characteristic, leave a characteristic out, and switch charts off. Edited text is set as
normal body text. Analysis values are read-only.

## Team values

Any field can hold a team value: a value typed into the app by one of the people using the
project, not by the developers. Two cases:

- **Fill:** Locatan returned nothing usable (`absent`, `failed`, `out_of_coverage`) or never has
  the field. The team value fills the gap.
- **Correct:** Locatan returned a value and the team knows better (site visit, ajuntament,
  surveyor). The team value is used; the Locatan value is kept and shown next to it.

Either way it carries author, date and an optional note on where it came from. Cards use it like
any other measurement. Deleting it brings back the Locatan value, or "no data".

**Status:** the detail panel of the water & sewer, main road access and land cover cards records
`team.water_connection`, `team.sewer_connection`, `team.road_access` and `team.planning_class`
(`PUT` / `DELETE /api/projects/{id}/values/{key}`). A report keeps them and sends them to the next
run of the plot. `team.plot_area_m2` is entered in the plot's details in the left column. The
other fields below are accepted by the backend; no screen asks for them yet.

Fields Locatan never returns, with fixed input types:

| Key | Input | Unit |
|---|---|---|
| `team.plot_area_m2` | number, > 0 (note says where from: listing, deed, Catastro, surveyor) | m2 |
| `team.planning_class` | choice: urban, developable, rural, other | — |
| `team.permitted_use` | text | — |
| `team.max_height_m` | number | m |
| `team.setback_m` | number | m |
| `team.water_connection` | choice: at the plot, nearby, none | — |
| `team.sewer_connection` | choice: at the plot, nearby, none | — |
| `team.gas_connection` | choice: at the plot, nearby, none | — |
| `team.road_access` | choice: paved, unpaved, none | — |

Add to this list only after agreeing it in chat. Choice values are stored as `urban`,
`developable`, `rural`, `other`; `at_the_plot`, `nearby`, `none`; `paved`, `unpaved`, `none`.

## Plot area

A drawn outline is never the plot. Even a careful trace is off by 10 to 20%, and it may cover a
different lot altogether (a listing can sell one 1,025 m² strip of a 4,491 m² cadastral parcel).
So nothing calls the drawn area "plot area".

- **Outline drawn on the map:** the polygon's area rounded to 2 significant figures, "≈ 3,800 m²",
  cited "Computed from the outline drawn on the map". It drives the sampling only, never a status.
- **Plot area** (team value `team.plot_area_m2`): what the listing, deed, Catastro or a surveyor says.
- **Mismatch note:** when the two differ by more than 20%, the report header says so and asks the
  team to check the drawing covers only the lot being assessed.
- Cards and the report say "the drawn area" wherever they describe what was measured.

API: `Project.area` = `{drawn, stated, note}`, also returned by `POST /api/projects/{id}/results`.

## Fetching

- **Sample points:** a regular grid inside the polygon, at most 24 points (one batch call of
  25 locations). 15 keys per point (`fields.SAMPLE_KEYS`).
- **Centre point, cards:** 14 keys (`characteristics.CARD_CENTROID_KEYS`), one call.
- Only what the ticked cards need, and only what is not measured yet.
- The full `analyse` route also fetches the other centre-point keys (53 in all, plus 5 slow ones);
  the cards do not need it.
- Never request a refused key (see [locatan-fields.md](locatan-fields.md#refused-fields)): one
  refused key fails the whole call. Bursts get "rate or concurrency limit reached".

Aggregating sample keys:

| Key | Aggregate |
|---|---|
| `elevation_m` | min, max, mean, max − min |
| `slope_deg` | max and mean (the card uses the per-point values: median, steep count) |
| `aspect_cardinal` | most common value |
| `within_floodplain_jrc`, `intersects_natura2000` | true if any sample is true |
| `flood_zone`, `wildfire_static_risk_class` | worst class |
| flood depths | max over the samples that are `ok` |
| `flood_cell_distance_100y_jrc_m`, `water_distance_m` | min |
| `land_cover_class`, `land_use_class` | each distinct value with its share of samples |

A key is unknown for the plot only if no sample is `ok`.

## Next: the full site report

Not built in the UI. The backend's `analyse` route already fetches these fields. Field status in
Lleida is in [locatan-fields.md](locatan-fields.md). **M** = municipality value, **T** =
census-tract value: label them so, never "plot".

| # | Section | Content |
|---|---|---|
| 1 | Site identification | Address, centre coordinates, drawn outline and plot area, `municipality`, `comarca`, jurisdictions, census tract |
| 2 | Planning and legal | Team values planning class, permitted use, max height, setback, a free-text box. Fixed disclaimer. Locatan zoning (`zoning_class`) covers the Barcelona metropolitan area only |
| 3 | Topography | the terrain and elevation cards |
| 4 | Ground and soil | `soil_texture_class`, `bedrock_depth_m`, labelled "indicative, not a geotechnical survey" |
| 5 | Climate | `temp_avg_c` M, `rainfall_mm_year` M, `solar_mj_m2_year` M (one year, 2025: say so), `mean_wind_speed_100m_ms` |
| 6 | Natural hazards | the flood card, plus wildfire (`wildfire_static_risk_class`, `wildfire_burned_since_1986`, `wildfire_high_risk_municipality` M), seismic (`seismic_pga_g`, `seismic_intensity`), Seveso sites |
| 7 | Environment | the land cover and protected areas cards, `tree_cover_pct`, `intersects_protected_area` |
| 8 | Utilities and energy | the electricity and water & sewer cards, `team.gas_connection` |
| 9 | Access and surroundings | the road card, plus nearest school, pharmacy, grocery store, fire station, shopping centre, `poi_count_1km` |
| 10 | Socio-economic and market | population, density, age, income T, unemployment, poverty T; sale price and rent M, `declared_rent_reference` T |
| 11 | Site visit | team free-text box |
| 12 | Next checks | written by code from the red flags and open items, each tied to its card |
| 13 | Sources | every measurement used, with provider, vintage, confidence and status; team values cite author and date |
