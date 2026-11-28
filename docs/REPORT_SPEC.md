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
and leaves clearly marked boxes for the rest.

## Sections

One document per project. Its figures come from several API calls (Locatan fetch, proximity,
geocode, optionally enrich) and may later come from other data APIs: each row of the sources
table names the provider as well as the source.

Fill type: **API** = filled from measurements (Locatan first, other providers if added). **CODE** = computed by us.
**LLM** = prose written from the check list only. **TEAM** = empty editable box, saved with the project.

Two blocks open the document before the numbered sections:

- **Header** (CODE): project name, date analysed, plot area, centroid coordinates,
  municipality, small static map of the polygon.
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
| 1 | Site identification | API + CODE | Address (geocode, when the user searched one), centroid coordinates, plot area (from the polygon). `municipality`, `comarca`, jurisdictions from `resolved_location` (returned by every fetch), census tract code from `declared_rent_reference.value.tract.code` |
| 2 | Planning and legal | TEAM | Empty box with the prompt: "Zoning class, permitted use, height, setbacks, protections, easements. Check with the ajuntament." Fixed disclaimer above it. Locatan zoning (`zoning_class`, `buildable_status_note`) covers the Barcelona metropolitan area only; cadastre needs Enrich (€0.25 per parcel) |
| 3 | Topography | API + CODE | `elevation_m` S (min, max, mean, height difference), `slope_deg` S (max and mean; show % too: tan(deg) × 100), `aspect_cardinal` S (most common) |
| 4 | Ground and soil | API | Labelled "indicative, not a geotechnical survey". `soil_texture_class`, `bedrock_depth_m`. Both low confidence and often `failed` |
| 5 | Climate | API | `temp_avg_c` M, `rainfall_mm_year` M, `solar_mj_m2_year` M (also as kWh/m² = MJ ÷ 3.6). All three are one year (2025), not climate normals: say so. `mean_wind_speed_100m_ms`, labelled "at 100 m above ground" |
| 6 | Natural hazards | API + CODE | **Flood:** `within_floodplain_jrc` S (the rule field), `flood_zone` S, `flood_depth_10y_m` / `flood_depth_100y_m` / `flood_depth_500y_m` S (MITECO), `flood_depth_100y_jrc_m` S, `flood_cell_distance_100y_jrc_m` S ("dry, but flooded ground 116 m away"), `water_distance_m` S. **Wildfire:** `wildfire_static_risk_class` S, `wildfire_burned_since_1986`, `wildfire_high_risk_municipality` M. **Seismic:** `seismic_pga_g`, `seismic_intensity`. **Ground:** `landslide_hazard_class`, `ground_hazard_class` (no data in Lleida, filled elsewhere in Catalonia). **Technological:** `distance_to_nearest_seveso_m`, `nearest_seveso_name`, `nearest_seveso_tier` |
| 7 | Environment | API | `land_cover_class` S, `land_use_class` S, `tree_cover_pct`. `intersects_natura2000` S, `nearest_natura2000_distance_m`, `nearest_natura2000_site_name`, `nearest_natura2000_site_type`. `intersects_protected_area`, `protected_area_name` (often `failed`). Noise and air: no data outside Barcelona; render the "no data" line |
| 8 | Utilities and energy | API | Electricity only. `nearest_substation_distance_m`, `grid_capacity_available_mw` with `grid_capacity_substation_name` and `grid_capacity_node_distance_m` (a grid node, not the plot; CNMC says informative only), `nearest_hv_line_distance_m` and `nearest_hv_line_voltage_kv` (supply and easement constraint). Water, sewer and gas: no Locatan data; say so |
| 9 | Access and surroundings | API | Straight-line distances: `nearest_major_road_distance_m` + `_name`, `nearest_rail_line_distance_m` (a line, not a station), `nearest_airport_distance_m` + `_name`, `nearest_school_distance_m` + `_name`, `nearest_pharmacy_distance_m` + `_name`, `nearest_grocery_store_distance_m` + `_name`, `nearest_fire_station_distance_m` + `_name`, `nearest_shopping_centre_distance_m` + `_name`, `poi_count_1km`. No hospital or public-transport stop data |
| 10 | Socio-economic and market | API | **People:** `population` M, `population_density_km2` M, `mean_age_years` M, `foreign_born_pct` T, `net_income_per_household_eur` T, `unemployment_rate_pct` M, `at_risk_of_poverty_pct` T. **Market:** `sale_price_mean_eur_m2` M, `rent_eur_month` M, `declared_rent_reference` T (show the latest median €/m²/month and P25 to P75; it is an object with a yearly series), `rented_dwellings_pct` T, `dwellings_started_year` M, `stock_built_last_20y_pct` M |
| 11 | Site visit | TEAM | Empty box with the prompt: "Photos, access, views, noise, vegetation, neighbours, existing structures." |
| 12 | Conclusions | LLM | Three strengths, three risks, three next checks, each tied to a check or measurement by id. Written from sections 1 to 10 only |
| 13 | Sources | CODE | Table: figure, value, unit, source (linked), dataset vintage, confidence, status. One row per measurement used, including the unknown ones. Values that are `failed` or `out_of_coverage` carry only `notes` (no source URL): show the note in the source column |

A section whose fields are all missing still renders, with "No data available from Locatan
for this plot".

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
- Unknown values render as a grey "no data" chip, never as 0 or a dash.
- Fixed disclaimer in section 2 and in the footer: "This report does not assess whether
  building is legally permitted. Planning status must be confirmed with the municipality."
- Footer: "Data: Locatan. Generated <date>. Project link: <url>".
- TEAM boxes are textareas on screen and plain text in print. Empty boxes print with their prompt in grey.

## LLM contract (`report.py`)

Input: JSON of `checks[]` (label, result, measured value with unit, condition) and the
measurements of sections 1 to 10. Output: JSON `{summary, strengths[3], risks[3], next_checks[3]}`.
Prompt rules: use only the given values; do not introduce any number that is not in the
input; do not say whether building is allowed; plain English, no marketing tone.
After the call, reject the output and use the template fallback if it contains a digit
sequence that does not appear in the input.
