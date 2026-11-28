# Report document spec

Route `/p/:id/report`. One scrollable A4-width page (max-width 800px, white, print CSS so
browser "Print -> Save as PDF" gives a clean file). It is a view of the `Project`, not a
separate stored file, so it is always in step with the map view.

## How a real site analysis is organised

Architectural site analyses cover the same families of information regardless of author:
location and legal description, physical features (topography, hydrology, soil), climate,
access and circulation, utilities, surrounding context, sensory factors (views, noise),
regulations, and a closing synthesis of constraints and opportunities. Part comes from desk
research, part only from a site visit. SiteScout fills the desk-research part from Locatan
as a first draft. The team completes the rest in the same document: it fills what Locatan
leaves empty and corrects what it knows better. Empty fields are expected; each one is an open
item the team can fill, not an error.

## Sections

One document per project. Its figures come from several API calls (Locatan fetch, proximity,
geocode, optionally enrich) and may later come from other data APIs: each row of the sources
table names the provider as well as the source.

Fill type: **API** = filled from measurements (Locatan first, other providers if added). **CODE** = computed by us.
**LLM** = prose written from the check list only. **TEAM** = filled by the team, saved with the
project: free-text boxes and team values (see [Team values](#team-values)). Every API field is
also editable by the team: an empty one can be filled, a filled one can be corrected.

Two blocks open the document before the numbered sections:

- **Header** (CODE + TEAM): project name, date analysed, the drawn outline's area and the plot
  area the team stated (see [Plot area](#plot-area)), centroid coordinates, municipality, small
  static map of the polygon.
- **Summary and criteria checklist** (CODE + LLM): verdict line ("Meets 7 of 9 criteria,
  1 deal-breaker failed: flood risk"), then one row per rule: label, measured value + unit,
  condition, result mark, source. Two or three sentences of LLM prose under it.

The 13 numbered sections follow. Field keys are Locatan fetch keys; their status in Lleida
is in [locatan-fields.md](locatan-fields.md). **S** = fetched at every sample point and
aggregated; every other key is fetched once at the centroid. **M** = municipality value,
**T** = census-tract value: label these "municipality" or "census tract" on the page,
never "plot".

| # | Section | Fill | Content and Locatan fields |
|---|---|---|---|
| 1 | Site identification | API + CODE + TEAM | Address (geocode, when the user searched one), centroid coordinates, outline drawn on the map (≈, rounded) and plot area (team value `team.plot_area_m2`), see [Plot area](#plot-area). `municipality`, `comarca`, jurisdictions from `resolved_location` (returned by every fetch), census tract code from `declared_rent_reference.value.tract.code` |
| 2 | Planning and legal | TEAM | Team values `team.planning_class`, `team.permitted_use`, `team.max_height_m`, `team.setback_m`, then a free-text box with the prompt: "Protections, easements, anything else from the ajuntament." Fixed disclaimer above it. Locatan zoning (`zoning_class`, `buildable_status_note`) covers the Barcelona metropolitan area only; where it returns a value, it is shown and the team can correct it. Cadastre needs Enrich (€0.25 per parcel) |
| 3 | Topography | API + CODE | `elevation_m` S (min, max, mean, height difference), `slope_deg` S (max and mean; show % too: tan(deg) × 100), `aspect_cardinal` S (most common) |
| 4 | Ground and soil | API | Labelled "indicative, not a geotechnical survey". `soil_texture_class`, `bedrock_depth_m`. Both low confidence and often `failed`; the team corrects them once a geotechnical survey exists |
| 5 | Climate | API | `temp_avg_c` M, `rainfall_mm_year` M, `solar_mj_m2_year` M (also as kWh/m² = MJ ÷ 3.6). All three are one year (2025), not climate normals: say so. `mean_wind_speed_100m_ms`, labelled "at 100 m above ground" |
| 6 | Natural hazards | API + CODE | **Flood:** `within_floodplain_jrc` S (the rule field), `flood_zone` S, `flood_depth_10y_m` / `flood_depth_100y_m` / `flood_depth_500y_m` S (MITECO), `flood_depth_100y_jrc_m` S, `flood_cell_distance_100y_jrc_m` S ("dry, but flooded ground 116 m away"), `water_distance_m` S. **Wildfire:** `wildfire_static_risk_class` S, `wildfire_burned_since_1986`, `wildfire_high_risk_municipality` M. **Seismic:** `seismic_pga_g`, `seismic_intensity`. **Ground:** `landslide_hazard_class`, `ground_hazard_class` (no data in Lleida, filled elsewhere in Catalonia). **Technological:** `distance_to_nearest_seveso_m`, `nearest_seveso_name`, `nearest_seveso_tier` |
| 7 | Environment | API | `land_cover_class` S, `land_use_class` S, `tree_cover_pct`. `intersects_natura2000` S, `nearest_natura2000_distance_m`, `nearest_natura2000_site_name`, `nearest_natura2000_site_type`. `intersects_protected_area`, `protected_area_name` (often `failed`). Noise and air: no data outside Barcelona; render the open item, and the team notes what it hears on the site visit |
| 8 | Utilities and energy | API | Electricity only. `nearest_substation_distance_m`, `grid_capacity_available_mw` with `grid_capacity_substation_name` and `grid_capacity_node_distance_m` (a grid node, not the plot; CNMC says informative only), `nearest_hv_line_distance_m` and `nearest_hv_line_voltage_kv` (supply and easement constraint). Water, sewer and gas: no Locatan data, so they are team values `team.water_connection`, `team.sewer_connection`, `team.gas_connection` |
| 9 | Access and surroundings | API | Straight-line distances: `nearest_major_road_distance_m` + `_name`, `nearest_rail_line_distance_m` (a line, not a station), `nearest_airport_distance_m` + `_name`, `nearest_school_distance_m` + `_name`, `nearest_pharmacy_distance_m` + `_name`, `nearest_grocery_store_distance_m` + `_name`, `nearest_fire_station_distance_m` + `_name`, `nearest_shopping_centre_distance_m` + `_name`, `poi_count_1km`. No hospital or public-transport stop data. Team value `team.road_access` (what reaches the plot itself) |
| 10 | Socio-economic and market | API | **People:** `population` M, `population_density_km2` M, `mean_age_years` M, `foreign_born_pct` T, `net_income_per_household_eur` T, `unemployment_rate_pct` M, `at_risk_of_poverty_pct` T. **Market:** `sale_price_mean_eur_m2` M, `rent_eur_month` M, `declared_rent_reference` T (show the latest median €/m²/month and P25 to P75; it is an object with a yearly series), `rented_dwellings_pct` T, `dwellings_started_year` M, `stock_built_last_20y_pct` M |
| 11 | Site visit | TEAM | Empty box with the prompt: "Photos, access, views, noise, vegetation, neighbours, existing structures." |
| 12 | Conclusions | LLM | Three strengths, three risks, three next checks, each tied to a check or measurement by id. Written from sections 1 to 10 only |
| 13 | Sources | CODE | Table: figure, value, unit, provider, source (linked), dataset vintage, confidence, status. One row per measurement used, including the unknown ones. Values that are `failed` or `out_of_coverage` carry only `notes` (no source URL): show the note in the source column. Team values show provider "Team", "Entered by <author>", the date and the note; if one replaced a Locatan value, the Locatan row stays in the table, marked "replaced by team value" |

A section whose fields are all missing still renders: each field shows as an open item,
"No data from Locatan · Add value".

## Team values

Any field in the report can hold a team value: a value typed into the app by one of the people
using the project (architect, client, engineer), not by the developers. Two cases:

- **Fill:** Locatan returned nothing usable (`absent`, `failed`, `out_of_coverage`) or never has
  the field. The team value fills the gap.
- **Correct:** Locatan returned a value and the team knows better (site visit, ajuntament,
  surveyor). The team value is used; the Locatan value is kept and shown next to it.

Either way the team value carries author, date and an optional note on where it came from
("phone call with the ajuntament, 30 Nov"). Checks use it like any other measurement. Deleting it
brings back the Locatan value, or "no data".

Fields Locatan never returns, with fixed input types so rules can test them:

| Key | Section | Input | Unit |
|---|---|---|---|
| `team.plot_area_m2` | 1 | number, > 0 (note says where from: listing, deed, Catastro, surveyor) | m2 |
| `team.planning_class` | 2 | choice: urban, developable, rural, other | — |
| `team.permitted_use` | 2 | text | — |
| `team.max_height_m` | 2 | number | m |
| `team.setback_m` | 2 | number | m |
| `team.water_connection` | 8 | choice: at the plot, nearby, none | — |
| `team.sewer_connection` | 8 | choice: at the plot, nearby, none | — |
| `team.gas_connection` | 8 | choice: at the plot, nearby, none | — |
| `team.road_access` | 9 | choice: paved, unpaved, none | — |

Add to this list only after agreeing it in chat. Free-text observations go in the Planning and
legal or Site visit box, not here. Choice values are stored as `urban`, `developable`, `rural`,
`other`; `at_the_plot`, `nearby`, `none`; `paved`, `unpaved`, `none`.

The cards use these values: water and sewer (both needed, otherwise the card stays unknown),
road access (the worst of the team's access and the main-road distance) and the planning class
(shown on the land card, which stays unknown: rule 4).

## Plot area

A drawn outline is never the plot. Even a careful trace is off by 10 to 20%, and it may cover a
different lot altogether (a listing can sell one 1,025 m² strip of a 4,491 m² cadastral parcel).
So the report never calls the drawn area "plot area".

- **Outline drawn on the map** (CODE): the polygon's area rounded to 2 significant figures,
  shown as "≈ 3,800 m²" with the citation "Computed from the outline drawn on the map",
  confidence low, note "Measured from the drawing, not a surveyed or legal area." It drives the
  sampling only, never a check.
- **Plot area** (TEAM, `team.plot_area_m2`): what the listing, the deed, Catastro or a surveyor
  says, with author, date and the note naming the source. "No data · Add value" until entered.
- **Mismatch note** (CODE): when the two differ by more than 20%, the header shows, for example,
  "The outline drawn on the map (≈ 3,800 m²) is 3.7 × the plot area entered by Anna (1,025 m²).
  Check that the drawing covers only the lot you are assessing: the results describe the drawn
  area." It is a note, not a check, and nothing changes the drawing by itself.
- The cards and the report say "the drawn area" wherever they describe what was measured.

API: `Project.area` = `{drawn, stated, note}` (`drawn` and `stated` are Measurements), also
returned by `POST /api/projects/{id}/results`.

## Fetching

73 keys in total: 15 at each sample point (the S keys), 58 at the centroid. `locatan_fetch`
takes at most 50 keys per call, so the centroid needs two calls. Run calls one after another,
not in parallel (the server answers "rate or concurrency limit reached" to bursts). Fetch M
and T keys once: they do not change inside a plot. Never request a refused key (see
[locatan-fields.md](locatan-fields.md#refused-fields)): one refused key fails the whole call.

Aggregating S keys over the sample points:

| Key | Aggregate |
|---|---|
| `elevation_m` | min, max, mean, max − min |
| `slope_deg` | max and mean |
| `aspect_cardinal` | most common value |
| `within_floodplain_jrc`, `intersects_natura2000` | true if any sample is true |
| `flood_zone`, `wildfire_static_risk_class` | worst class |
| flood depths | max over the samples that are `ok` |
| `flood_cell_distance_100y_jrc_m`, `water_distance_m` | min |
| `land_cover_class`, `land_use_class` | each distinct value with its share of samples |

A key is unknown for the plot only if no sample is `ok`. Record how many samples were `ok`
("4 of 5 sample points"), for the `<Figure>` popover.

## Rendering rules

- Every number is a `<Figure>` component: value + unit, dotted underline, click opens a
  popover with source name (link), dataset vintage, confidence, and "n sample points" when aggregated.
- Aggregated values show as a range when min and max differ: "316 to 330 m".
- Unknown values render as a grey "no data" chip with "Add value" beside it, never as 0 or a dash.
- Team values render like any `<Figure>` plus a small "Team" tag. The popover shows author, date,
  note and, if it replaced one, the Locatan value with its source. It also offers Edit and Remove.
- Fixed disclaimer in section 2 and in the footer: "This report does not assess whether
  building is legally permitted. Planning status must be confirmed with the municipality."
- Footer: "Data: Locatan. Generated <date>. Project link: <url>".
- TEAM boxes are textareas on screen and plain text in print. Empty boxes print with their prompt in grey.
- In print, open items print as "No data, to be completed by the team", so a handed-over
  report shows exactly what is still missing.

## LLM contract (`report.py`)

Input: JSON of `checks[]` (label, result, measured value with unit, condition) and the
measurements of sections 1 to 10, team values included, each with its provider. Output: JSON
`{summary, strengths[3], risks[3], next_checks[3]}`. Prompt rules: use only the given values; do
not introduce any number that is not in the input; say "the team reports" for team values,
never present them as Locatan data; open items are good candidates for next checks; do not say
whether building is allowed, even when a planning class was entered; plain English, no
marketing tone.
After the call, reject the output and use the template fallback if it contains a digit
sequence that does not appear in the input.
