# Locatan fields for a building plot (Lleida)

What Locatan really returns for a plot in Lleida, measured on 2026-11-28 through the Locatan
MCP tools (`locatan_country_coverage`, `locatan_coverage`, `locatan_list_fields`,
`locatan_fetch`, `locatan_proximity`). Release `hackathon-readiness-2307-20261128`.
This file feeds sections 1 and 3 to 10 of [REPORT_SPEC.md](REPORT_SPEC.md) and the rule list
of the "apartment block" preset.

## What to take from this

- **The data is enough for the report.** 219 fields were fetched at each point: 153 came back
  `ok` in Lleida centre and 150 on the Segre bank. The report uses 73 of them. Every data
  section (1 and 3 to 10) has `ok` fields.
- **A slope field exists.** `slope_deg` (degrees, ICGC 2 m terrain model, high confidence) and
  `elevation_m` are `ok` at every point tried. Note the unit is degrees, not percent: a rule
  written as `slope_pct <= 10` needs `tan(slope_deg) * 100`, or should be rewritten in degrees.
- **Flood works as the demo deal-breaker.** A point on the river bank (41.6138, 0.6288) returns
  7.3 m depth in the 100-year JRC map and `within_floodplain_jrc = true`. See
  [Flood probe](#flood-probe-a-point-that-fails).
- **Flood depth is `absent` when the point is dry.** The design rule "missing data is unknown,
  never a pass" would turn every dry plot into "unknown" if the rule reads a depth field. Use
  `within_floodplain_jrc` (always `ok`, true or false) as the rule field and show the depths as
  detail.
- **Zoning is not served in Lleida.** `zoning_class` and `buildable_status_note` are
  `out_of_coverage` (the source covers the Barcelona metropolitan area only). Section 2 stays a
  TEAM box, as planned.
- **Gaps are the team's to fill.** Zoning, water, sewer and gas are never served in Lleida, and
  many other fields come back `absent` or `failed` at some points. That is expected: every such
  field shows as "No data · Add value" and the user (the project team) enters it in the app (see
  [REPORT_SPEC.md, Team values](REPORT_SPEC.md#team-values)). Never fill a gap from another field
  or a guess.
- **Proximity sets are almost empty.** Only `@airports` and `@ports` are loaded. `@substations`
  answers "members are not loaded on this server". Use the `nearest_*_distance_m` fetch fields
  for sections 8 and 9 instead; they return the same straight-line distances.
- **Broadband, PVGIS solar, climate normals, cadastre, asking prices and buildings are refused**
  for this account (HTTP 403). Section 8 can only cover electricity, and section 9 roads,
  rail and amenities. See [Refused fields](#refused-fields).
- **Three upstream sources failed on every attempt** (two attempts per point): SoilGrids (soil
  texture), Copernicus tree cover and EEA CDDA (nationally protected areas). The backend must
  treat `failed` as unknown and should cache a good response for the demo plot.

Suggested rule fields, all `ok` at both points: `slope_deg`, `within_floodplain_jrc`,
`water_distance_m`, `wildfire_static_risk_class`, `seismic_pga_g`,
`distance_to_nearest_seveso_m`, `intersects_natura2000`, `nearest_major_road_distance_m`,
`nearest_substation_distance_m`, `nearest_school_distance_m`, `land_cover_class`.

## Points tested

| Point | Lat, lng | Where | Fields fetched | ok | absent | out_of_coverage | failed |
|---|---|---|---|---|---|---|---|
| Lleida centre | 41.6176, 0.6200 | Built-up block, 743 m from the Segre | 219 | 153 | 48 | 12 | 6 |
| Segre bank | 41.6125, 0.6300 | Built-up block in Cappont, 260 m from the Segre | 219 | 150 | 47 | 12 | 10 |
| Flood probe | 41.6138, 0.6288 | River bank, 90 m from the Segre centre line | 12 | 12 | 0 | 0 | 0 |

Both main points resolve to the same jurisdictions: municipi Lleida (`ES-CT-25120`), comarca
Segrià, province Lleida (`ES-L`), region Catalonia (`ES-CT`), Spain, EU. They fall in different
census tracts (centre: D05 S003, INE 2512005003; Segre: D02 S003, INE 2512002003).

## Coverage for ES

From `locatan_country_coverage("ES")` and `locatan_coverage(41.6176, 0.62)`:

- Roughly 250 fetch fields are configured for ES, from 34 sources (ICGC, IGN, MITECO, JRC, EEA,
  Copernicus, OSM, Gencat, CNMC, ISRIC, Global Wind Atlas, MIVAU and Locatan's own regional
  metrics).
- The point in Lleida is `covered: true` and lists the same keys plus about 15 municipality
  metrics that are served but missing from the fetch catalogue listing (`livability_score`,
  `stock_built_*_pct`, `ruined_agri_buildings_km2`, the `*_density_km2` set, `catalan_*_pct`).
- "Configured" does not mean "has a value here". Many ES keys really cover Catalonia only
  (ICGC, Gencat, AMB, OSM extracts), and some cover Barcelona only (AMB zoning, street noise
  and air).
- Area lookup and area search work (grains: municipi, barri, census tract). Parcel scheme is
  `es_refcat`, but `parcel_search` is false and no permits are loaded for ES.
- The fetch catalogue has 274 fields, all free: 198 point grain, 68 unit grain (municipality or
  census tract), 3 both, 5 street grain (Barcelona). The full Locatan catalogue has 595.

## How to read the tables

- **Status** is what `locatan_fetch` returned. `ok`: a value. `absent`: the source covers the
  point and has nothing there (for flood this means "dry in the map", not "safe").
  `out_of_coverage`: the source does not cover the point. `failed`: upstream error or timeout,
  retryable. Only `ok` carries data.
- **Example value** is the value at Lleida centre. When the Segre bank differs it is shown as
  `centre / Segre`.
- **Grain**: a note of "M" means the value is for the whole municipality of Lleida, "T" means
  the census tract. Label these "municipality" or "census tract" in the report, not "plot".
- Each fetched value also carries `source_url`, `licence`, `attribution`, `confidence`
  (high, medium, low), `dataset_vintage` and `notes`. The report's sources table can be built
  from these directly.
- `locatan_fetch` takes at most 50 fields per call. One refused field fails the whole call.

## Flood probe: a point that fails

41.6138, 0.6288, on the bank between the old town and Cappont. All `ok`.

| Key | Unit | Value | Source |
|---|---|---|---|
| `within_floodplain_jrc` | — | true | JRC / CEMS-EFAS river flood maps v3.1.1 |
| `flood_zone_jrc` | — | high (flooded in the 10-year map) | JRC / CEMS-EFAS |
| `flood_cell_distance_100y_jrc_m` | m | 0 | JRC / CEMS-EFAS |
| `flood_depth_10y_jrc_m` | m | 6.8 | JRC / CEMS-EFAS |
| `flood_depth_100y_jrc_m` | m | 7.3 | JRC / CEMS-EFAS |
| `flood_depth_500y_jrc_m` | m | 7.6 | JRC / CEMS-EFAS |
| `flood_zone` | — | medium (fluvial) | MITECO SNCZI flood maps via IDEE |
| `flood_depth_100y_m` | m | 2.948 | MITECO SNCZI flood maps via IDEE |
| `water_distance_m` | m | 90 | Locatan hydrography (OSM) |
| `land_cover_class` | — | bare | ICGC Cobertes del Sol 2024 |
| `slope_deg` | deg | 7.9 | ICGC MDT 2 m |
| `elevation_m` | m | 145.14 | ICGC MDT 2 m |

The two flood sources disagree on depth (7.3 m against 2.9 m for the 100-year flood). JRC cells
are 90 m wide and include the river channel; MITECO is the official Spanish map. Prefer MITECO
depths when both are `ok`, and JRC for the yes/no rule because it never returns `absent`.

A plot drawn 150 m further from the river (the Segre bank point) is dry in every map, with the
nearest flooded cell 116 m away. For the demo, draw the plot so that at least one sample point
lands on the bank.

## Fields by report section

Section numbers follow the 13-section report in [REPORT_SPEC.md](REPORT_SPEC.md). "In report" marks the 73 fields the report uses, listed first in each table; the other fields were fetched but are not shown. Sections 11 to 13 (site visit, conclusions, sources) take no Locatan fields.

### Section 1: Site identification

| In report | Key | Unit | Description | Lleida centre | Segre bank | Example value (centre / Segre) | Source |
|---|---|---|---|---|---|---|---|
| **yes** | `municipality` | — | Municipality name. | ok | ok | Lleida | Locatan boundaries |
| **yes** | `comarca` | — | Comarca name. | ok | ok | Segrià | Locatan boundaries |

### Section 2: Planning and legal (TEAM box: Locatan has no data here for Lleida)

| In report | Key | Unit | Description | Lleida centre | Segre bank | Example value (centre / Segre) | Source |
|---|---|---|---|---|---|---|---|
| no | `zoning_class` | — | Land class the planning source gives this point, on one common scale across sources. | out_of_coverage (AMB = Barcelona metro area only) | out_of_coverage (AMB = Barcelona metro area only) | — | AMB planning refos |
| no | `zoning_class_source` | — | The class label exactly as the source publishes it, with the municipal plan's own label where given. | out_of_coverage (AMB = Barcelona metro area only) | out_of_coverage (AMB = Barcelona metro area only) | — | AMB planning refos |
| no | `zoning_qualification` | — | Detailed use of the land (qualificacio) as the planning source publishes it: a synthetic MUC code and description, plus the municipal zoning key when given. | absent (no qualification published here) | absent (no qualification published here) | — | AMB planning refos |
| no | `buildable_status_note` | — | Plain-language reading aid: what the zoning class means, what it does not prove, the general plan in force where known and the data vintage. | out_of_coverage (AMB = Barcelona metro area only) | out_of_coverage (AMB = Barcelona metro area only) | — | AMB planning refos |

### Section 3: Topography

| In report | Key | Unit | Description | Lleida centre | Segre bank | Example value (centre / Segre) | Source |
|---|---|---|---|---|---|---|---|
| **yes** | `elevation_m` | m | Ground elevation above mean sea level at the point, in metres. | ok | ok | 174.04 / 146.49 | ICGC MDT 2 m |
| **yes** | `slope_deg` | deg | Terrain slope in degrees (0 flat, 90 vertical) over a small window around the point. | ok | ok | 0.9 / 0.7 | ICGC MDT 2 m |
| **yes** | `aspect_cardinal` | — | Compass direction the ground faces at the point (the downhill direction), one of eight cardinal points, or flat. | ok | ok | flat | ICGC MDT 2 m |

### Section 4: Ground and soil (indicative only)

| In report | Key | Unit | Description | Lleida centre | Segre bank | Example value (centre / Segre) | Source |
|---|---|---|---|---|---|---|---|
| **yes** | `soil_texture_class` | — | USDA soil texture class of the topsoil (0-30 cm), derived from the sand, silt and clay fractions. | ok (nearest valid pixel 707 m away) | failed (circuit open, then timeout 90 s; retryable) | clay_loam / — | ISRIC SoilGrids 2.0 (250 m) |
| **yes** | `bedrock_depth_m` | m | Modelled depth from the surface to solid bedrock, in metres. Deprecated: a coarse global model (2017 SoilGrids, 250 m), unfit for foundation decisions; no replacement. | ok (modelled, low confidence, deprecated field) | failed (timeout 40 s on 2 attempts, retryable) | 21.52 / — | ISRIC SoilGrids 2017 BDTICM (250 m) |
| no | `soil_clay_pct` | % | Clay content of the topsoil (0-30 cm) as a percentage of the fine earth by mass. | failed (timeout 90 s on 2 attempts, retryable) | failed (circuit open, then timeout 90 s; retryable) | — | ISRIC SoilGrids 2.0 (250 m) |
| no | `soil_sand_pct` | % | Sand content of the topsoil (0-30 cm) as a percentage of the fine earth by mass. | failed (timeout 90 s on 2 attempts, retryable) | failed (circuit open, then timeout 90 s; retryable) | — | ISRIC SoilGrids 2.0 (250 m) |
| no | `soil_silt_pct` | % | Silt content of the topsoil (0-30 cm) as a percentage of the fine earth by mass. | failed (timeout 90 s on 2 attempts, retryable) | failed (circuit open, then timeout 90 s; retryable) | — | ISRIC SoilGrids 2.0 (250 m) |
| no | `soil_organic_carbon_g_kg` | g/kg | Soil organic carbon content of the topsoil (0-30 cm), grams of carbon per kilogram of fine earth. | ok (nearest valid pixel 707 m away) | failed (circuit open, then timeout 90 s; retryable) | 17.28 / — | ISRIC SoilGrids 2.0 (250 m) |
| no | `soil_ph` | pH | Soil acidity (pH measured in water) of the topsoil (0-30 cm). | ok (nearest valid pixel 707 m away) | failed (circuit open, then timeout 90 s; retryable) | 7.85 / — | ISRIC SoilGrids 2.0 (250 m) |

### Section 5: Climate

| In report | Key | Unit | Description | Lleida centre | Segre bank | Example value (centre / Segre) | Source |
|---|---|---|---|---|---|---|---|
| **yes** | `temp_avg_c` | degC | Average annual air temperature, degrees Celsius. Served from the point-grain E-OBS 1995-2024 normal (0.25 degree grid); the municipality weather-station series … | ok (municipality grain) | ok (municipality grain) | 15.88 | Locatan regional metrics (meteocat-xema), 2025 |
| **yes** | `rainfall_mm_year` | mm/year | Total annual rainfall, millimetres per year. Served from the point-grain E-OBS 1995-2024 precipitation normal (0.25 degree grid); the municipality weather-station series … | ok (municipality grain) | ok (municipality grain) | 388 | Locatan regional metrics (meteocat-xema), 2025 |
| **yes** | `solar_mj_m2_year` | MJ/m2/year | Annual solar irradiance, from the nearest weather station. | ok (municipality grain) | ok (municipality grain) | 6004.2 | Locatan regional metrics (meteocat-xema), 2025 |
| **yes** | `mean_wind_speed_100m_ms` | m/s | Global Wind Atlas v4 (DTU / World Bank), 250 m, long-term mean. Mean annual wind speed 100 m above ground at the point, m/s. | ok | ok | 4.41 / 4.35 | Global Wind Atlas v4 (DTU / World Bank) |
| no | `mean_wind_speed_120m_ms` | m/s | Global Wind Atlas v4 (DTU / World Bank), 250 m, long-term mean. Mean annual wind speed at 120 m, m/s, interpolated. | ok (interpolated 100-150 m) | ok (interpolated 100-150 m) | 4.65 / 4.59 | Global Wind Atlas v4 (DTU / World Bank) |
| no | `mean_wind_speed_150m_ms` | m/s | Global Wind Atlas v4 (DTU / World Bank), 250 m, long-term mean. Mean annual wind speed 150 m above ground, m/s. | ok | ok | 4.95 / 4.89 | Global Wind Atlas v4 (DTU / World Bank) |
| no | `mean_wind_speed_200m_ms` | m/s | Global Wind Atlas v4 (DTU / World Bank), 250 m, long-term mean. Mean annual wind speed 200 m above ground, m/s. | ok | ok | 5.34 / 5.27 | Global Wind Atlas v4 (DTU / World Bank) |
| no | `wind_power_density_100m_wm2` | W/m2 | Global Wind Atlas v4 (DTU / World Bank), 250 m, long-term mean. Mean annual wind power density 100 m above ground, W per square metre of rotor swept area. | ok | ok | 145.2 / 130.5 | Global Wind Atlas v4 (DTU / World Bank) |
| no | `weibull_a_100m_ms` | m/s | Global Wind Atlas v4 (DTU / World Bank), 250 m, long-term mean. Weibull scale parameter A of the combined wind speed distribution at 100 m, m/s. | ok | ok | 4.87 / 4.83 | Global Wind Atlas v4 (DTU / World Bank) |
| no | `weibull_k_100m` | — | Global Wind Atlas v4 (DTU / World Bank), 250 m, long-term mean. Weibull shape parameter k of the combined wind speed distribution at 100 m (dimensionless). | ok | ok | 1.45 / 1.52 | Global Wind Atlas v4 (DTU / World Bank) |
| no | `wind_capacity_factor_pct` | % | Global Wind Atlas v4 (DTU / World Bank), 250 m, long-term mean. Capacity factor of a generic IEC class II wind turbine at 100 m hub height, as a percentage of rated … | ok | ok | 14.99 / 14.55 | Global Wind Atlas v4 (DTU / World Bank) |
| no | `wind_capacity_factor_iec3_pct` | % | Global Wind Atlas v4 (DTU / World Bank), 250 m, long-term mean. Capacity factor of a generic IEC class III (low-wind) wind turbine at 100 m hub height, % (GWA layer … | ok | ok | 17.48 / 17.14 | Global Wind Atlas v4 (DTU / World Bank) |

### Section 6: Natural hazards

| In report | Key | Unit | Description | Lleida centre | Segre bank | Example value (centre / Segre) | Source |
|---|---|---|---|---|---|---|---|
| **yes** | `within_floodplain_jrc` | — | Whether the point's own 90 m cell is flooded in the 500-year river flood map of JRC / CEMS-EFAS (the modelled river floodplain). | ok | ok | false | JRC / CEMS-EFAS river flood maps v3.1.1 |
| **yes** | `flood_zone` | — | River-flood hazard class at the point, from the most frequent flood scenario that reaches it: high = flooded in the 10-year scenario, medium = in the 100-year but not … | absent (no flooded cell in T10/T100/T500) | absent (no flooded cell in T10/T100/T500) | — | MITECO SNCZI flood maps via IDEE |
| **yes** | `flood_depth_10y_m` | m | Modelled river flood depth above ground, 10-year return period. | absent (no flooded cell) | absent (no flooded cell) | — | MITECO SNCZI flood maps via IDEE |
| **yes** | `flood_depth_100y_m` | m | Modelled river flood depth above ground, 100-year return period. | absent (no flooded cell) | absent (no flooded cell) | — | MITECO SNCZI flood maps via IDEE |
| **yes** | `flood_depth_500y_m` | m | Modelled river flood depth above ground, 500-year return period. | absent (no flooded cell) | absent (no flooded cell) | — | MITECO SNCZI flood maps via IDEE |
| **yes** | `flood_depth_100y_jrc_m` | m | Modelled river flood depth above ground in the 90 m cell containing the point, 100-year return period (JRC / CEMS-EFAS Europe maps). | absent (dry at own 90 m cell) | absent (own 90 m cell dry; flooded cell 116 m away (3.10 m)) | — | JRC / CEMS-EFAS river flood maps v3.1.1 |
| **yes** | `flood_cell_distance_100y_jrc_m` | m | Distance in metres to the nearest 90 m cell that is flooded in the 100-year river flood (JRC / CEMS-EFAS), searched within about 550 m; 0 means the point's own cell is … | absent (no flooded cell within ~550 m) | ok (nearest flooded cell is 3.10 m deep) | — / 116 | JRC / CEMS-EFAS river flood maps v3.1.1 |
| **yes** | `water_distance_m` | m | Straight-line distance in metres from the point to the nearest river, lake or reservoir. | ok (nearest: river el Segre) | ok (nearest: river el Segre) | 743 / 260 | Locatan hydrography (OSM) |
| **yes** | `wildfire_static_risk_class` | — | Static wildfire risk class at the point from the Generalitat map (risc estatic): low, moderate, high or very_high. | ok (class 1 of 4) | ok (class 1 of 4) | low | Gencat VEGETACIO WMS (wildfire layers) |
| **yes** | `wildfire_burned_since_1986` | — | Whether the point lies inside a mapped wildfire perimeter from 1986 to 2024 (Generalitat de Catalunya fire perimeters). | ok | ok | false | Gencat VEGETACIO WMS (wildfire layers) |
| **yes** | `wildfire_high_risk_municipality` | — | Whether the municipality of the point is on the Generalitat list of municipalities of high wildfire risk (municipis d'alt risc d'incendi forestal). | ok (Lleida is on the regulatory list) | ok (Lleida is on the regulatory list) | true | Gencat VEGETACIO WMS (wildfire layers) |
| **yes** | `seismic_pga_g` | g | Peak ground acceleration with a 475-year return period (about a 10% chance of being exceeded in 50 years), in units of g, from the IGN seismic hazard map of Spain. | ok | ok | 0.03 | IGN Spain seismic hazard map 2015 |
| **yes** | `seismic_intensity` | intensity degree | Macroseismic intensity expected with a 475-year return period, as the integer degree (6 = VI, 7 = VII), from the IGN seismic hazard map of Spain. | ok | ok | 5 | IGN Spain seismic hazard map 2015 |
| **yes** | `landslide_hazard_class` | — | Geological hazard class for landslide (esllavissades) at the point, from the ICGC 1:25,000 geological hazards map of Catalonia. | out_of_coverage (sheet not published) | out_of_coverage (sheet not published) | — | ICGC geological hazards map 1:25,000 |
| **yes** | `ground_hazard_class` | — | Geological hazard class (the highest of the mapped ground phenomena) at the point: the ICGC 1:25,000 map in Catalonia, the Govern d'Andorra geological hazard map (2016) … | out_of_coverage (sheet not published) | out_of_coverage (sheet not published) | — | ICGC geological hazards map 1:25,000 |
| **yes** | `distance_to_nearest_seveso_m` | m | Straight-line distance to the nearest establishment on the Catalan major-accident (Seveso) register within 10 km, in metres. The note names it and its tier. | ok | ok | 3435 / 2633 | Gencat Seveso register, 2026-08 |
| **yes** | `nearest_seveso_name` | — | Name of the nearest establishment on the Catalan major-accident (Seveso) register within 10 km: the facility behind distance_to_nearest_seveso_m. | ok | ok | EXOLUM CORPORATION, S.A. | Gencat Seveso register, 2026-08 |
| **yes** | `nearest_seveso_tier` | — | Tier of the nearest Seveso establishment: upper (more hazardous substances, stricter duties) or lower. | ok | ok | upper | Gencat Seveso register, 2026-08 |
| no | `flood_zone_jrc` | — | River-flood hazard class at the point from the JRC / CEMS-EFAS maps: high = the point's own 90 m cell is flooded in the 10-year scenario, medium = in the 100-year but … | absent (dry in 10/100/500-year maps) | absent (dry in 10/100/500-year maps) | — | JRC / CEMS-EFAS river flood maps v3.1.1 |
| no | `flood_depth_10y_jrc_m` | m | Modelled river flood depth above ground in the 90 m cell containing the point, 10-year return period (JRC / CEMS-EFAS Europe maps). | absent (dry at own 90 m cell) | absent (own cell dry; flooded cell 116 m away (2.50 m)) | — | JRC / CEMS-EFAS river flood maps v3.1.1 |
| no | `flood_depth_20y_jrc_m` | m | Modelled river flood depth above ground in the 90 m cell containing the point, 20-year return period (JRC / CEMS-EFAS Europe maps). | absent (dry at own 90 m cell) | absent (own cell dry; flooded cell 116 m away (2.80 m)) | — | JRC / CEMS-EFAS river flood maps v3.1.1 |
| no | `flood_depth_50y_jrc_m` | m | Modelled river flood depth above ground in the 90 m cell containing the point, 50-year return period (JRC / CEMS-EFAS Europe maps). | absent (dry at own 90 m cell) | absent (own cell dry; flooded cell 116 m away (3.00 m)) | — | JRC / CEMS-EFAS river flood maps v3.1.1 |
| no | `flood_depth_200y_jrc_m` | m | Modelled river flood depth above ground in the 90 m cell containing the point, 200-year return period (JRC / CEMS-EFAS Europe maps). | absent (dry at own 90 m cell) | absent (own cell dry; flooded cell 116 m away (3.20 m)) | — | JRC / CEMS-EFAS river flood maps v3.1.1 |
| no | `flood_depth_500y_jrc_m` | m | Modelled river flood depth above ground in the 90 m cell containing the point, 500-year return period (JRC / CEMS-EFAS Europe maps). | absent (dry at own 90 m cell) | absent (own cell dry; flooded cell 116 m away (3.40 m)) | — | JRC / CEMS-EFAS river flood maps v3.1.1 |
| no | `coastal_flood_depth_500y_m` | m | Modelled sea-flood water depth above ground at the point for a 500-year coastal flood (SNCZI coastal hazard map). | absent (no flooded cell; not proof of no risk) | absent (no flooded cell; not proof of no risk) | — | MITECO SNCZI flood maps via IDEE |
| no | `distance_to_water_km` | km | Distance from the unit to the nearest natural water body. | ok (municipality grain) | ok (municipality grain) | 0.6 | Locatan regional metrics (osm·overpass), 2026 |
| no | `wildfire_latest_burn_year` | year | Year of the most recent mapped wildfire perimeter that covers the point: Generalitat de Catalunya perimeters 1986 to 2024 in Catalonia, EFFIS burnt areas 2016 to 2025 … | absent (never burned on record) | absent (never burned on record) | — | Gencat VEGETACIO WMS (wildfire layers) |
| no | `wildfire_risk_class` | — | Wildfire hazard class of the municipality containing the point: the Catalan civil-protection plan (INFOCAT) band 1-5 grouped as low (1-2), medium (3), high (4-5). | absent (no value for this unit) | absent (no value for this unit) | — | Gencat INFOCAT municipal wildfire band |
| no | `wildfire_basic_hazard_index` | — | Basic wildfire hazard of forest land at the point, class 1 (lowest) to 10 (highest), from the Generalitat de Catalunya basic fire hazard map (perill basic d'incendi). | absent (not forest land) | absent (not forest land) | — | Gencat VEGETACIO WMS (wildfire layers) |
| no | `fuel_flammability_class` | — | Flammability of the vegetation fuel at the point, from the Generalitat flammability index v3: very_low, low, moderate, high or very_high. | absent (no vegetation fuel mapped) | absent (no vegetation fuel mapped) | — | Gencat VEGETACIO WMS (wildfire layers) |
| no | `seismic_pga_eshm20_g` | g | Peak ground acceleration with a 475-year return period (10 % chance of exceedance in 50 years), mean of the European ESHM20 model on reference rock, in units of g. | ok (475-year PGA on rock) | ok (475-year PGA on rock) | 0.0225 | ESHM20 (EFEHR, ETH Zurich) |
| no | `rockfall_hazard_class` | — | Geological hazard class for rockfall (desprendiments) at the point, from the ICGC 1:25,000 geological hazards map of Catalonia. | out_of_coverage (sheet not published) | out_of_coverage (sheet not published) | — | ICGC geological hazards map 1:25,000 |
| no | `collapse_hazard_class` | — | Geological hazard class for ground collapse (esfondraments) at the point, from the ICGC 1:25,000 geological hazards map of Catalonia. | out_of_coverage (sheet not published) | out_of_coverage (sheet not published) | — | ICGC geological hazards map 1:25,000 |

### Section 7: Environment

| In report | Key | Unit | Description | Lleida centre | Segre bank | Example value (centre / Segre) | Source |
|---|---|---|---|---|---|---|---|
| **yes** | `land_cover_class` | — | Physical land cover at the point (what covers the ground), in one classification that is the same whatever the source. | ok | ok | built_up | ICGC Cobertes del Sol 2024 |
| **yes** | `land_use_class` | — | What the land at the point is used for, as far as the mapping source says (separate from physical cover). | ok | ok | residential | ICGC Cobertes del Sol 2024 |
| **yes** | `tree_cover_pct` | % | Tree canopy cover, 0 to 100 percent, of the 10 m pixel at the point (Copernicus High Resolution Layer, reference year 2018). | failed (upstream ConnectError on 2 attempts, retryable) | failed (upstream ConnectError on 2 attempts, retryable) | — | Copernicus HRL Tree Cover Density 2018 |
| **yes** | `intersects_natura2000` | — | Whether the point intersects a Natura 2000 site (EU Habitats and Birds Directive network, EEA end-2024 dataset). In Portugal, the point is tested against the published … | ok | ok | false | EEA Natura 2000 end-2024 |
| **yes** | `nearest_natura2000_distance_m` | m | Distance in metres from the point to the nearest Natura 2000 site (EU Habitats and Birds Directive network); 0 means the point is inside a site. | ok | ok | 5170 / 4226 | EEA Natura 2000 end-2024 |
| **yes** | `nearest_natura2000_site_name` | — | Name of the nearest Natura 2000 site (the one behind nearest_natura2000_distance_m). | ok | ok | Secans de Mas de Melons-Alfés | EEA Natura 2000 end-2024 |
| **yes** | `nearest_natura2000_site_type` | — | Designation type of the nearest Natura 2000 site: spa = bird protection area (Birds Directive), sci = habitat area (Habitats Directive: SCI or SAC), spa_sci = both with … | ok | ok | spa | EEA Natura 2000 end-2024 |
| **yes** | `intersects_protected_area` | — | Whether the point lies inside a protected area of the World Database on Protected Areas (any designation: national parks, nature reserves, Natura 2000, Ramsar, regional … | failed (timeout 20 s on 2 attempts, retryable) | failed (timeout 20 s on 2 attempts, retryable) | — | EEA CDDA v21 |
| **yes** | `protected_area_name` | — | Name(s) of the WDPA protected area(s) containing the point, joined with '; ', strictest IUCN category first (WDPA local mirror; the EEA CDDA national designations answer … | failed (timeout 20 s on 2 attempts, retryable) | failed (timeout 20 s on 2 attempts, retryable) | — | EEA CDDA v21 |
| no | `land_cover_source_class` | — | The source's own class name and code for the point, kept so land_cover_class can be checked. | ok | ok | Eixample (ICGC 22) | ICGC Cobertes del Sol 2024 |
| no | `ndvi_current` | — | Normalised difference vegetation index (-1 to 1) of the 10 m Sentinel-2 pixel at the point, from the newest scene with a clear pixel (the acquisition date is the value's … | ok (scene 2026-11-27) | ok (scene 2026-11-27) | 0.058 / 0.074 | Sentinel-2 L2A (Planetary Computer) |
| no | `ndvi_change_5y` | — | Change in NDVI of the 10 m Sentinel-2 pixel at the point over five years: the newest clear pixel minus the clear pixel closest to the same day of year five years earlier … | ok (confidence low) | ok (confidence low) | 0.005 / -0.004 | Sentinel-2 L2A (Planetary Computer) |
| no | `natura2000_site_name` | — | Name and code of the Natura 2000 site(s) containing the point, joined with '; '. | absent (not inside a site) | absent (not inside a site) | — | EEA Natura 2000 end-2024 |
| no | `nearest_natura2000_site_code` | — | Natura 2000 SITECODE of the nearest site, for example ES5110024. | ok | ok | ES0000021 | EEA Natura 2000 end-2024 |
| no | `nearest_natura2000_site_area_ha` | ha | Area in hectares of the nearest Natura 2000 site (the one behind nearest_natura2000_distance_m); the site that contains the point when there is one. | ok | ok | 7605.81 | EEA Natura 2000 end-2024 |
| no | `nearest_natura2000_bioregion` | — | Biogeographical region(s) of the nearest (or containing) Natura 2000 site, joined with ", " (for example Mediterranean, Alpine, Atlantic). | ok | ok | Mediterranean | EEA Natura 2000 end-2024 |
| no | `nearest_natura2000_species_count` | — | Number of species listed in the standard data form of the nearest (or containing) Natura 2000 site for which the site is designated (Birds Directive Annex I and … | ok | ok | 63 | EEA Natura 2000 end-2024 |
| no | `nearest_spa_distance_m` | m | Distance in metres to the nearest Natura 2000 bird protection area (SPA, Birds Directive); 0 means inside. A proxy for bird (avifauna) sensitivity near the point. | ok | ok | 5170 / 4226 | EEA Natura 2000 end-2024 |
| no | `nearest_natura2000_has_priority_habitat` | — | True when the Natura 2000 site that contains the point lists at least one priority habitat type of the Habitats Directive (marked with an asterisk in Annex I). | absent (not inside a site) | absent (not inside a site) | — | EEA Natura 2000 end-2024 |
| no | `natura2000_priority_habitat_codes` | — | Habitats Directive Annex I priority habitat codes with their names for the Natura 2000 site(s) that contain the point, for example "9180* Tilio-Acerion forests of … | absent (not inside a site) | absent (not inside a site) | — | EEA Natura 2000 end-2024 |
| no | `intersects_critical_habitat` | — | True when the point lies inside a Natura 2000 site that lists at least one species with significant population or one priority habitat type in its standard data form. | ok | ok | false | EEA Natura 2000 end-2024 |
| no | `critical_habitat_status` | — | Natura 2000 designation of the site containing the point (or the nearest within 1 km): spa (Birds Directive), sci (Habitats Directive SCI/SAC) or spa_sci, with the site … | absent (no site within 1000 m) | absent (no site within 1000 m) | — | EEA Natura 2000 end-2024 |
| no | `critical_habitat_annex_ii_species_count` | — | Number of non-bird species (Habitats Directive Annex II) with significant population listed for the Natura 2000 site containing the point (or nearest within 1 km), … | absent (no site within 1000 m) | absent (no site within 1000 m) | — | EEA Natura 2000 end-2024 |
| no | `street_noise_lden_db` | dB | Day-evening-night road noise (Lden) at Barcelona street façades, as the City's 2017 dB(A) bands: at a point, along a named street, or the share of an area's street … | out_of_coverage (Barcelona city only) | out_of_coverage (Barcelona city only) | — | Barcelona street segments (noise 2017, air 2024) |
| no | `street_no2_ugm3` | ug/m3 | Annual mean NO2 at Barcelona street level, as the City's 2024 bands in ug/m3: at a point, along a named street, or the share of an area's street length at 20 or more … | out_of_coverage (Barcelona city only) | out_of_coverage (Barcelona city only) | — | Barcelona street segments (noise 2017, air 2024) |

### Section 8: Utilities and energy

| In report | Key | Unit | Description | Lleida centre | Segre bank | Example value (centre / Segre) | Source |
|---|---|---|---|---|---|---|---|
| **yes** | `nearest_substation_distance_m` | m | Straight-line distance to the nearest grid substation in OpenStreetMap (pole transformers and railway traction excluded). 0 means the point is inside the mapped … | ok | ok | 1154 / 1555 | OSM power infrastructure (Geofabrik), 2026-10-26 |
| **yes** | `grid_capacity_available_mw` | MW | Firm demand-access capacity available in MW at the nearest grid node in the CNMC public register (all Spanish distributors), highest across the voltage levels of that … | ok (node LLEIDA, informative only) | ok (node LLEIDA EST (Electra Redenergia), 132 kV; informative only) | 0 / 73.7 | CNMC demand-access capacity by node, 2026-10 |
| **yes** | `grid_capacity_substation_name` | — | Name of the substation behind grid_capacity_available_mw, as published by the CNMC (or by e-distribucion in the fallback). | ok | ok | LLEIDA / LLEIDA EST | CNMC demand-access capacity by node, 2026-10 |
| **yes** | `grid_capacity_node_distance_m` | m | Straight-line distance in metres to the grid node behind grid_capacity_available_mw. | ok | ok | 3979 / 3139 | CNMC demand-access capacity by node, 2026-10 |
| **yes** | `nearest_hv_line_distance_m` | m | Straight-line distance from the point to the nearest high-voltage power line (voltage tag of at least 66 kV) in OpenStreetMap. | ok (75 untagged lines within 5 km not counted) | ok (76 untagged lines within 5 km not counted) | 3578 / 2572 | OSM power infrastructure (Geofabrik), 2026-10-26 |
| **yes** | `nearest_hv_line_voltage_kv` | kV | Voltage in kV of the nearest high-voltage line (the line behind nearest_hv_line_distance_m). When the OSM tag lists several values, the highest. | ok | ok | 220 | OSM power infrastructure (Geofabrik), 2026-10-26 |
| no | `nearest_substation_name` | — | Name tag of the nearest OSM grid substation (the one behind nearest_substation_distance_m). | absent (no name tag) | absent (no name tag) | — | OSM power infrastructure (Geofabrik), 2026-10-26 |
| no | `nearest_substation_voltage_kv` | kV | Highest voltage in kV tagged on the nearest OSM grid substation. | absent (voltage tag missing) | absent (voltage tag missing) | — | OSM power infrastructure (Geofabrik), 2026-10-26 |
| no | `nearest_substation_operator` | — | Operator tag of the nearest OSM grid substation. | absent (no operator tag) | absent (no operator tag) | — | OSM power infrastructure (Geofabrik), 2026-10-26 |
| no | `nearest_substation_type` | — | OSM substation=* type of the nearest grid substation (transmission, distribution, industrial...). | absent (no type tag) | absent (no type tag) | — | OSM power infrastructure (Geofabrik), 2026-10-26 |
| no | `substations_within_5km_count` | — | Number of OSM grid substations (pole transformers and railway traction excluded) within 5 km of the point. | ok | ok | 8 | OSM power infrastructure (Geofabrik), 2026-10-26 |
| no | `grid_capacity_operator` | — | Name of the distribution network operator that owns the nearest CNMC demand node (the one behind grid_capacity_available_mw). | ok | ok | EDISTRIBUCIÓN REDES DIGITALES S.L.U. / ELECTRA REDENERGIA SL | CNMC demand-access capacity by node, 2026-10 |
| no | `nearest_hv_line_operator` | — | Operator tag of the nearest high-voltage OSM power line. | ok | ok | Red Eléctrica de España | OSM power infrastructure (Geofabrik), 2026-10-26 |
| no | `hv_lines_within_5km_count` | — | Number of OSM power-line ways of at least the high-voltage threshold within 5 km (5000 m) of the point. | ok | ok | 15 / 17 | OSM power infrastructure (Geofabrik), 2026-10-26 |
| no | `max_hv_line_voltage_kv_within_5km` | kV | Highest voltage in kV among OSM power lines of at least 66 kV within 5 km (5000 m, straight line) of the point. | ok | ok | 220 | OSM power infrastructure (Geofabrik), 2026-10-26 |
| no | `nearest_untagged_line_distance_m` | m | Straight-line distance in metres from the point to the nearest OpenStreetMap power line (power=line or minor_line) that has no readable voltage tag. | ok (voltage unknown) | ok (voltage unknown) | 1012 / 821 | OSM power infrastructure (Geofabrik), 2026-10-26 |
| no | `nearest_transformer_distance_m` | m | Straight-line distance to the nearest OSM power=transformer with a primary voltage of at least the high-voltage threshold. | ok (>= 66 kV primary) | ok (>= 66 kV primary) | 10305 / 11211 | OSM power infrastructure (Geofabrik), 2026-10-26 |
| no | `nearest_gas_pipeline_distance_m` | m | Straight-line distance from the point to the nearest natural-gas pipeline mapped in OpenStreetMap (man_made=pipeline, substance=gas), at most 50 km away. | ok | ok | 2347 / 2475 | OSM power infrastructure (Geofabrik), 2026-10-26 |
| no | `gas_pipelines_within_5km_count` | — | Number of OSM gas pipeline ways within 5 km of the point. | ok | ok | 2 | OSM power infrastructure (Geofabrik), 2026-10-26 |
| no | `nearest_oil_pipeline_distance_m` | m | Straight-line distance to the nearest oil or fuel pipeline mapped in OpenStreetMap (man_made=pipeline, substance=oil or fuel), at most 50 km away. | ok (Exolum, underground) | ok (Exolum, underground) | 2427 / 2382 | OSM power infrastructure (Geofabrik), 2026-10-26 |
| no | `nearest_power_plant_distance_m` | m | Straight-line distance to the nearest OSM power plant (power=plant, or a generator of 1 MW or more not inside a plant; wind turbines within 1 km of each other count as … | ok | ok | 1797 / 2552 | OSM power infrastructure (Geofabrik), 2026-10-26 |
| no | `nearest_power_plant_type` | — | Primary energy source of the nearest OSM power plant (plant:source or generator:source), for example solar, wind, hydro, gas, nuclear. | ok | ok | solar | OSM power infrastructure (Geofabrik), 2026-10-26 |
| no | `nearest_power_plant_name` | — | Name tag of the nearest OSM power plant (power=plant, or a generator of 1 MW or more not inside a plant; wind turbines within 1 km of each other count as one wind farm). | absent (no name tag) | absent (no name tag) | — | OSM power infrastructure (Geofabrik), 2026-10-26 |
| no | `nearest_power_plant_capacity_mw` | MW | Declared electrical output in MW of the nearest OSM power plant (plant:output:electricity or generator:output:electricity). | absent (no output tag) | absent (no output tag) | — | OSM power infrastructure (Geofabrik), 2026-10-26 |
| no | `nearest_utility_solar_facility_distance_m` | m | Straight-line distance to the nearest utility-scale solar facility in OSM: a power=plant with plant:source=solar, or a solar generator declaring 1 MW or more. | ok | ok | 1797 / 2552 | OSM power infrastructure (Geofabrik), 2026-10-26 |
| no | `nearest_wind_turbine_distance_m` | m | Straight-line distance to the nearest individual wind turbine mapped in OpenStreetMap (power=generator, generator:source=wind), at most 200 km away. | ok | ok | 25466 / 24947 | OSM power infrastructure (Geofabrik), 2026-10-26 |
| no | `water_l_per_cap_day` | L/person/day | Domestic water consumption per resident per day (ACA comarca figures; Andorra national). | ok (municipality grain) | ok (municipality grain) | 123.79 | Locatan regional metrics (aca-comarca), 2025 |
| no | `water_total_m3_year` | m3/year | Total water consumption in the year (ACA). | ok (municipality grain) | ok (municipality grain) | 17309908 | Locatan regional metrics (aca-comarca), 2025 |

### Section 9: Access and surroundings

| In report | Key | Unit | Description | Lleida centre | Segre bank | Example value (centre / Segre) | Source |
|---|---|---|---|---|---|---|---|
| **yes** | `nearest_major_road_distance_m` | m | Straight-line distance to the nearest motorway, trunk or primary road in OpenStreetMap (link roads excluded). | ok | ok | 438 / 324 | OSM POIs / transport extract, 2026-11-26 |
| **yes** | `nearest_major_road_name` | — | Name tag (or reference such as C-32, AP-7) of the nearest major road. | ok | ok | Gran Passeig de Ronda / Avinguda de Blondel | OSM POIs / transport extract, 2026-11-26 |
| **yes** | `nearest_rail_line_distance_m` | m | Straight-line distance to the nearest mainline railway mapped in OpenStreetMap (railway=rail without a service tag: sidings and yards excluded; metro and tram excluded). | ok | ok | 897 / 832 | OSM POIs / transport extract, 2026-11-26 |
| **yes** | `nearest_airport_distance_m` | m | Straight-line distance to the nearest mapped IATA-tagged aerodrome geometry, where the qualified extract establishes the complete nearest distance. | ok | ok | 12502 / 13401 | OSM POIs / transport extract, 2026-11-26 |
| **yes** | `nearest_airport_name` | — | OSM name of the aerodrome behind nearest_airport_distance_m. | ok | ok | Aeroport Lleida-Alguaire | OSM POIs / transport extract, 2026-11-26 |
| **yes** | `nearest_school_distance_m` | m | Straight-line distance from the point to the nearest school mapped in OpenStreetMap. | ok | ok | 174 / 122 | OSM POIs / transport extract, 2026-11-26 |
| **yes** | `nearest_school_name` | — | Name tag of the nearest school in OpenStreetMap (the one behind nearest_school_distance_m). | ok | ok | Col·legi Sant Jaume - Les Heures - ESO/Batxillerat / Escola Camps Elisis | OSM POIs / transport extract, 2026-11-26 |
| **yes** | `nearest_pharmacy_distance_m` | m | Straight-line distance from the point to the nearest pharmacy mapped in OpenStreetMap. | ok | ok | 157 / 109 | OSM POIs / transport extract, 2026-11-26 |
| **yes** | `nearest_pharmacy_name` | — | Name tag of the nearest pharmacy in OpenStreetMap (the one behind nearest_pharmacy_distance_m). | ok | ok | Anadón Solé / Mestre Gorné | OSM POIs / transport extract, 2026-11-26 |
| **yes** | `nearest_grocery_store_distance_m` | m | Straight-line distance from the point to the nearest grocery store or supermarket mapped in OpenStreetMap. | ok | ok | 35 / 37 | OSM POIs / transport extract, 2026-11-26 |
| **yes** | `nearest_grocery_store_name` | — | Name tag of the nearest grocery store or supermarket in OpenStreetMap (the one behind nearest_grocery_store_distance_m). | ok | ok | Balmes Supermercat / BonÀrea | OSM POIs / transport extract, 2026-11-26 |
| **yes** | `nearest_fire_station_distance_m` | m | Straight-line distance from the point to the nearest fire station mapped in OpenStreetMap. | ok | ok | 1414 / 2420 | OSM POIs / transport extract, 2026-11-26 |
| **yes** | `nearest_fire_station_name` | — | Name tag of the nearest fire station in OpenStreetMap (the one behind nearest_fire_station_distance_m). | ok | ok | Bombers de Lleida | OSM POIs / transport extract, 2026-11-26 |
| **yes** | `nearest_shopping_centre_distance_m` | m | Straight-line distance from the point to the nearest shopping centre mapped in OpenStreetMap. | ok | ok | 5660 / 6664 | OSM POIs / transport extract, 2026-11-26 |
| **yes** | `nearest_shopping_centre_name` | — | Name tag of the nearest shopping centre in OpenStreetMap (the one behind nearest_shopping_centre_distance_m). | ok | ok | MovieSpace Centre | OSM POIs / transport extract, 2026-11-26 |
| **yes** | `poi_count_1km` | — | Number of OSM points of interest within 1 km (1000 m, straight line) of the point, over eleven kinds: fire station, grocery, restaurant, cafe, bar, pharmacy, bank, fuel … | ok | ok | 513 / 282 | OSM POIs / transport extract, 2026-11-26 |
| no | `nearest_major_road_class` | — | OSM highway class of the nearest major road: motorway, trunk or primary. | ok (ref N-230) | ok | primary | OSM POIs / transport extract, 2026-11-26 |
| no | `nearest_long_haul_rail_corridor_distance_m` | m | Straight-line distance to the nearest OSM railway=rail way tagged usage=main (main line), skipping branch, industrial and untagged lines. | ok | ok | 897 / 832 | OSM POIs / transport extract, 2026-11-26 |
| no | `airports_within_25km_count` | airports | Count of mapped IATA codes whose aerodrome geometry lies within 25 km; returned only when the complete circle is assessed. | out_of_coverage (count circle crosses extract boundary) | out_of_coverage (count circle crosses extract boundary) | — | OSM POIs / transport extract, 2026-11-26 |
| no | `nearest_port_distance_m` | m | Straight-line distance to the nearest mapped port or ferry-terminal geometry, where the qualified extract establishes the complete nearest distance. | out_of_coverage (extract cannot establish nearest) | out_of_coverage (extract cannot establish nearest) | — | OSM POIs / transport extract, 2026-11-26 |
| no | `nearest_port_name` | — | OSM name of the mapped port or ferry terminal behind nearest_port_distance_m. | out_of_coverage (extract cannot establish nearest) | out_of_coverage (extract cannot establish nearest) | — | OSM POIs / transport extract, 2026-11-26 |
| no | `ports_within_5km_count` | features | Count of mapped port/ferry-terminal features within 5 km; returned only when the complete circle is assessed. | ok | ok | 0 | OSM POIs / transport extract, 2026-11-26 |
| no | `coast_distance_m` | m | Straight-line distance in metres from the point to the nearest stored coastline. | ok | ok | 71012 / 70139 | Locatan hydrography (OSM) |
| no | `distance_to_coast_km` | km | Distance from the unit to the sea. | ok (municipality grain) | ok (municipality grain) | 71.6 | Locatan regional metrics (osm·overpass), 2026 |
| no | `nearest_fuel_station_distance_m` | m | Straight-line distance from the point to the nearest fuel station mapped in OpenStreetMap. | ok | ok | 737 / 629 | OSM POIs / transport extract, 2026-11-26 |
| no | `nearest_fuel_station_name` | — | Name tag of the nearest fuel station in OpenStreetMap (the one behind nearest_fuel_station_distance_m). | ok | ok | Estació de Servei Repsol Centre Lleida / Ballenoil | OSM POIs / transport extract, 2026-11-26 |
| no | `nearest_bank_distance_m` | m | Straight-line distance from the point to the nearest bank mapped in OpenStreetMap. | ok | ok | 115 / 58 | OSM POIs / transport extract, 2026-11-26 |
| no | `nearest_bank_name` | — | Name tag of the nearest bank in OpenStreetMap (the one behind nearest_bank_distance_m). | ok | ok | BBVA / Caixabank | OSM POIs / transport extract, 2026-11-26 |
| no | `nearest_restaurant_distance_m` | m | Straight-line distance from the point to the nearest restaurant mapped in OpenStreetMap. | ok | ok | 20 / 122 | OSM POIs / transport extract, 2026-11-26 |
| no | `nearest_restaurant_name` | — | Name tag of the nearest restaurant in OpenStreetMap (the one behind nearest_restaurant_distance_m). | ok | ok | Umai Ramen / Buteko | OSM POIs / transport extract, 2026-11-26 |
| no | `nearest_cafe_distance_m` | m | Straight-line distance from the point to the nearest cafe mapped in OpenStreetMap. | ok | ok | 34 / 127 | OSM POIs / transport extract, 2026-11-26 |
| no | `nearest_cafe_name` | — | Name tag of the nearest cafe in OpenStreetMap (the one behind nearest_cafe_distance_m). | ok | ok | La Tapeta Cafeteria / Cafeteria Els Amics | OSM POIs / transport extract, 2026-11-26 |
| no | `nearest_bar_distance_m` | m | Straight-line distance from the point to the nearest bar or pub mapped in OpenStreetMap. | ok | ok | 27 / 46 | OSM POIs / transport extract, 2026-11-26 |
| no | `nearest_bar_name` | — | Name tag of the nearest bar or pub in OpenStreetMap (the one behind nearest_bar_distance_m). | ok | ok | Pecaditos / Essers | OSM POIs / transport extract, 2026-11-26 |
| no | `nearest_lodging_distance_m` | m | Straight-line distance from the point to the nearest hotel, hostel or guest house mapped in OpenStreetMap. | ok | ok | 320 / 384 | OSM POIs / transport extract, 2026-11-26 |
| no | `nearest_lodging_name` | — | Name tag of the nearest hotel, hostel or guest house in OpenStreetMap (the one behind nearest_lodging_distance_m). | ok | ok | Hostal Jerico / Hotel Real | OSM POIs / transport extract, 2026-11-26 |
| no | `school_density_km2` | pois/km2 | Schools per km2 in the municipality. | ok (M, 2026) | ok (M, 2026) | 0.62 | Locatan regional metrics (derived·pois) |
| no | `transit_density_km2` | pois/km2 | Transit stops per km2 in the municipality. | ok (M, 2026) | ok (M, 2026) | 0.01 | Locatan regional metrics (derived·pois) |
| no | `park_density_km2` | pois/km2 | Parks per km2 in the municipality. | ok (M, 2026) | ok (M, 2026) | 0.43 | Locatan regional metrics (derived·pois) |
| no | `supermarket_density_km2` | pois/km2 | Supermarkets per km2 in the municipality. | ok (M, 2026) | ok (M, 2026) | 0.43 | Locatan regional metrics (derived·pois) |
| no | `bar_restaurant_density_km2` | pois/km2 | Bars and restaurants per km2 in the municipality. | ok (M, 2026) | ok (M, 2026) | 2.36 | Locatan regional metrics (derived·pois) |

### Section 10: Socio-economic and market

| In report | Key | Unit | Description | Lleida centre | Segre bank | Example value (centre / Segre) | Source |
|---|---|---|---|---|---|---|---|
| **yes** | `population` | people | Resident population of the unit, from the municipal register (Padro) in Catalonia and the Andorran statistics office. | ok (M, 2025) | ok (M, 2025) | 146266 | Locatan regional metrics (idescat·pmh) |
| **yes** | `population_density_km2` | people/km2 | Resident population per square kilometre of the unit's area. | ok (M, 2025) | ok (M, 2025) | 690.28 | Locatan regional metrics (idescat·pmh-derived) |
| **yes** | `mean_age_years` | years | Mean age of the resident population. | ok (M, 2025) | ok (M, 2025) | 42.33 | Locatan regional metrics (idescat-derived) |
| **yes** | `foreign_born_pct` | % | Share of residents born abroad (INE Censo Anual). | ok (T, 2025) | ok (T, 2025) | 37.87 / 32.63 | Locatan regional metrics (ine·censo-anual) |
| **yes** | `net_income_per_household_eur` | EUR | Net income per household (INE ADRH). | ok (T, 2023) | ok (T, 2023) | 35751 / 37828 | Locatan regional metrics (ine·adrh) |
| **yes** | `unemployment_rate_pct` | % | Registered unemployment rate (Catalonia: SOC administrative rate; Andorra: statistics office). | ok (M, 2026-09) | ok (M, 2026-09) | 10.05 | Locatan regional metrics (observatoritreball.soc) |
| **yes** | `at_risk_of_poverty_pct` | % | Share of residents below 60 % of the national median income (INE ADRH). | ok (T, 2023) | ok (T, 2023) | 27.6 / 20.5 | Locatan regional metrics (ine·adrh) |
| **yes** | `sale_price_mean_eur_m2` | EUR/m2 | Average sale price per square metre of registered home sales. | ok (M, 2026-Q3) | ok (M, 2026-Q3) | 1564 | Locatan regional metrics (registradores·eri) |
| **yes** | `rent_eur_month` | EUR/month | Average monthly rent of new rental contracts (Incasol in Catalonia; Andorran statistics office). | ok (M, 2025) | ok (M, 2025) | 578.84 | Locatan regional metrics (incasol) |
| **yes** | `declared_rent_reference` | EUR/m2/month | MIVAU SERPAVI historical collective-housing rents for the census tract containing the point: median, P25/P75, sample size, source year and citation. | ok (tract 2512005003; object value with yearly points) | ok (tract 2512002003; object value with yearly points) | 2024 median 7.927 EUR/m2/month (P25 5.789, P75 10.0, n=259); series 2011-2024 / 2024 median 7.37 EUR/m2/month (P25 6.154, P75 8.586, n=211); series 2011-2024 | MIVAU SERPAVI |
| **yes** | `rented_dwellings_pct` | % | Share of dwellings that are rented (INE census 2021). | ok (T, 2021) | ok (T, 2021) | 24.17 / 23.41 | Locatan regional metrics (ine·cens2021) |
| **yes** | `dwellings_started_year` | dwellings/year | Dwellings whose construction started in the year. | ok (M, 2025) | ok (M, 2025) | 223 | Locatan regional metrics (idescat) |
| **yes** | `stock_built_last_20y_pct` | % | Share of the building stock built in the last 20 years (Catastro). | ok (M, 2026) | ok (M, 2026) | 7.1 | Locatan regional metrics (catastro·inspire) |
| no | `population_total` | people | Resident population of the municipality, parish or census unit containing the point. | ok (M, 2025) | ok (M, 2025) | 146266 | Locatan regional metrics (idescat·pmh) |
| no | `population_spanish` | people | Residents with Spanish nationality. | ok (M, 2025) | ok (M, 2025) | 113095 | Locatan regional metrics (idescat) |
| no | `population_foreign` | people | Residents with a foreign nationality (total). | ok (M, 2025) | ok (M, 2025) | 34274 | Locatan regional metrics (idescat) |
| no | `households` | households | Number of households in the unit. | ok (M, 2021) | ok (M, 2021) | 54543 | Locatan regional metrics (idescat) |
| no | `higher_ed_pct` | % | Share of residents aged 15+ who completed higher education (INE Censo Anual). | ok (T, 2024) | ok (T, 2024) | 35.28 / 35.37 | Locatan regional metrics (ine·censo-anual) |
| no | `births_year` | births/year | Live births registered in the year. | ok (M, 2024) | ok (M, 2024) | 1074 | Locatan regional metrics (idescat·ep) |
| no | `birth_rate_permille` | permille | Births per 1,000 residents in the year. | ok (M, 2024) | ok (M, 2024) | 7.42 | Locatan regional metrics (idescat·ep-derived) |
| no | `deaths_year` | deaths/year | Deaths registered in the year. | ok (M, 2024) | ok (M, 2024) | 1169 | Locatan regional metrics (idescat·ep) |
| no | `death_rate_permille` | permille | Deaths per 1,000 residents in the year. | ok (M, 2024) | ok (M, 2024) | 8.08 | Locatan regional metrics (idescat·ep-derived) |
| no | `unemployed_registered_people` | people | People registered as unemployed. | ok (M, 2026-10) | ok (M, 2026-10) | 7400 | Locatan regional metrics (observatoritreball.soc) |
| no | `employed_people` | people | Employed residents, derived from the unemployment rate and registered unemployed. | ok (M, 2026-09) | ok (M, 2026-09) | 63150 | Locatan regional metrics (observatoritreball.soc) |
| no | `employment_rate_pct` | % | Employed share of residents aged 16+ (INE Censo Anual). | ok (T, 2024) | ok (T, 2024) | 45.83 / 56.23 | Locatan regional metrics (ine·censo-anual) |
| no | `net_income_per_capita_eur` | EUR | Net income per resident (INE ADRH). | ok (T, 2023) | ok (T, 2023) | 14968 / 15310 | Locatan regional metrics (ine·adrh) |
| no | `net_income_equivalised_eur` | EUR | Net income per consumption unit, OECD-modified scale (INE ADRH). | ok (T, 2023) | ok (T, 2023) | 21500 / 22557 | Locatan regional metrics (ine·adrh) |
| no | `median_income_equivalised_eur` | EUR | Median net income per consumption unit (INE ADRH). | ok (T, 2023) | ok (T, 2023) | 17850 / 19950 | Locatan regional metrics (ine·adrh) |
| no | `gross_income_per_capita_eur` | EUR | Gross (pre-tax and transfers) income per resident (INE ADRH). | ok (T, 2023) | ok (T, 2023) | 18295 / 18978 | Locatan regional metrics (ine·adrh) |
| no | `gross_income_per_household_eur` | EUR | Gross income per household (INE ADRH). | ok (T, 2023) | ok (T, 2023) | 43699 / 46893 | Locatan regional metrics (ine·adrh) |
| no | `rfdb_per_capita_eur` | EUR | Gross disposable household income per resident (Idescat comarca figures). | ok (M, 2023) | ok (M, 2023) | 18371 | Locatan regional metrics (idescat-comarca) |
| no | `gdp_per_capita_eur` | EUR | Gross domestic product per resident (Idescat comarca figures; Andorra national). | ok (M, 2023) | ok (M, 2023) | 35130 | Locatan regional metrics (idescat-comarca) |
| no | `income_below_10k_pct` | % | Share of residents with equivalised income under 10,000 EUR (INE ADRH). | ok (T, 2023) | ok (T, 2023) | 21.2 / 15.3 | Locatan regional metrics (ine·adrh) |
| no | `gini_index` | index | Gini inequality index of income, 0 to 100 (INE ADRH). | ok (T, 2023) | ok (T, 2023) | 35 / 32.1 | Locatan regional metrics (ine·adrh) |
| no | `p80p20_ratio` | ratio | Income of the top quintile divided by the bottom quintile (INE ADRH). | ok (T, 2023) | ok (T, 2023) | 3.3 / 2.7 | Locatan regional metrics (ine·adrh) |
| no | `ist_index` | index | Idescat socioeconomic territorial index (IST), Catalonia = 100. | ok (T, 2024) | ok (T, 2024) | 83.2 / 93.8 | Locatan regional metrics (idescat·ist) |
| no | `crime_rate_permille` | permille | Reported offences per 1,000 residents (Mossos d'Esquadra in Catalonia; Andorran police). | ok (T, 2025) | ok (T, 2025) | 64.25 | Locatan regional metrics (mossos-abp) |
| no | `livability_score` | z | Composite livability z-score of the municipality (Locatan derived). | ok (M, 2026, z-score) | ok (M, 2026, z-score) | -0.14 | Locatan regional metrics (derived·composite) |
| no | `catalan_speaks_pct` | % | Share of residents who speak Catalan (Idescat, 2011). | ok (M, 2011) | ok (M, 2011) | 75.2 | Locatan regional metrics (idescat·emex) |
| no | `rent_est_eur_m2_month` | EUR/m2/month | Estimated rent per square metre: average rent divided by mean dwelling area. | ok (M, 2025) | ok (M, 2025) | 7.038 | Locatan regional metrics (derived: rent_eur_month / mean_dwelling_area_m2) |
| no | `mean_dwelling_area_m2` | m2 | Mean dwelling area of the unit. | ok (M, 2021) | ok (M, 2021) | 82.25 | Locatan regional metrics (idescat·emex) |
| no | `dwellings_started_public_year` | dwellings/year | Publicly protected dwellings whose construction started in the year. | ok (M, 2025) | ok (M, 2025) | 11 | Locatan regional metrics (idescat) |
| no | `stock_built_pre_1950_pct` | % | Share of the municipality's building stock built before 1950 (Catastro). | ok (M, 2026) | ok (M, 2026) | 15.34 | Locatan regional metrics (catastro·inspire) |
| no | `stock_built_last_50y_pct` | % | Share of the building stock built in the last 50 years (Catastro). | ok (M, 2026) | ok (M, 2026) | 41.69 | Locatan regional metrics (catastro·inspire) |
| no | `ruined_agri_buildings_km2` | buildings/km2 | Ruined agricultural buildings per km2 (Catastro). | ok (M, 2026) | ok (M, 2026) | 0.18 | Locatan regional metrics (catastro·inspire) |
| no | `population_growth_rate_permille` | permille | Total population growth rate of the municipality containing the point: natural increase plus net migration, per 1 000 inhabitants in the year, Idescat EMEX. | absent (no value for the units at this point) | absent (no value for the units at this point) | — | Locatan regional metrics |
| no | `net_migration_rate_permille` | permille | Net migration rate of the municipality containing the point: balance of arrivals and departures per 1 000 inhabitants in the year, Idescat EMEX. | absent (no value for the units at this point) | absent (no value for the units at this point) | — | Locatan regional metrics |
| no | `internal_net_migration_people` | people | Internal migratory net balance of the municipality containing the point (arrivals minus departures to other Catalan and Spanish municipalities, persons in the year), … | absent (no value for the units at this point) | absent (no value for the units at this point) | — | Locatan regional metrics |
| no | `labour_force_people` | people | Active population (employed plus unemployed) of the municipality containing the point, Idescat EMEX table 'Population by relation with activity' (reference year in the … | absent (no value for the units at this point) | absent (no value for the units at this point) | — | Locatan regional metrics |
| no | `social_security_affiliations_people` | people | Affiliations to Social Security (all regimes) of the municipality containing the point, Idescat EMEX (monthly figure, month in the vintage). | absent (no value for the units at this point) | absent (no value for the units at this point) | — | Locatan regional metrics |
| no | `land_value_eur_m2` | EUR/m2 | Cadastral land value per square metre (Barcelona). | absent (no value for the units at this point) | absent (no value for the units at this point) | — | Locatan regional metrics |
| no | `sale_transactions_quarter` | transactions/quarter | Registered home sales in the quarter (Barcelona). | absent (no value for the units at this point) | absent (no value for the units at this point) | — | Locatan regional metrics |
| no | `rental_contracts_quarter` | contracts/quarter | New rental contracts registered in the quarter (Barcelona). | absent (no value for the units at this point) | absent (no value for the units at this point) | — | Locatan regional metrics |
| no | `dwellings_permitted_quarter` | dwellings/quarter | Dwellings foreseen in major-works licences granted in the quarter (Barcelona). | absent (no value for the units at this point) | absent (no value for the units at this point) | — | Locatan regional metrics |
| no | `tourist_dwellings` | dwellings | Dwellings licensed for tourist use (HUT licences, Barcelona). | absent (no value for the units at this point) | absent (no value for the units at this point) | — | Locatan regional metrics |
| no | `juridical_owner_pct` | % | Share of dwellings owned by a company rather than a person (Barcelona). | absent (no value for the units at this point) | absent (no value for the units at this point) | — | Locatan regional metrics |
| no | `county_population_growth_pct` | percent | One-year population growth of the comarca (county) containing the point, in percent: natural increase plus net migration over the year, Idescat EMEX (rate per 1 000 … | absent (no value for the units at this point) | absent (no value for the units at this point) | — | Locatan regional metrics |
| no | `county_net_migration_rate_permille` | permille | Net migration rate of the comarca (county) containing the point, per 1 000 inhabitants in the year, Idescat EMEX. | absent (no value for the units at this point) | absent (no value for the units at this point) | — | Locatan regional metrics |
| no | `county_internal_net_migration_people` | people | Internal migratory net balance of the comarca (county) containing the point (arrivals minus departures to other Catalan and Spanish comarcas and municipalities, persons … | absent (no value for the units at this point) | absent (no value for the units at this point) | — | Locatan regional metrics |
| no | `county_employed_people` | people | Employed population of the comarca (county) containing the point, residence basis, Idescat EMEX table 'Population by relation with activity'. | absent (no value for the units at this point) | absent (no value for the units at this point) | — | Locatan regional metrics |
| no | `county_labour_force_people` | people | Active population (employed plus unemployed) of the comarca (county) containing the point, Idescat EMEX table 'Population by relation with activity'. | absent (no value for the units at this point) | absent (no value for the units at this point) | — | Locatan regional metrics |
| no | `county_social_security_affiliations_people` | people | Affiliations to Social Security (all regimes) in the comarca (county) containing the point, Idescat EMEX, monthly figure. | absent (no value for the units at this point) | absent (no value for the units at this point) | — | Locatan regional metrics |
| no | `county_dwellings_started_year` | dwellings/year | Dwellings started in the year in the comarca (county) containing the point, Idescat EMEX 'Housing construction'. The nearest open series to building permits: dwellings … | absent (no value for the units at this point) | absent (no value for the units at this point) | — | Locatan regional metrics |
| no | `county_dwellings_started_public_year` | dwellings/year | State-subsidised (public) dwellings started in the year in the comarca (county) containing the point, Idescat EMEX 'Housing construction'. | absent (no value for the units at this point) | absent (no value for the units at this point) | — | Locatan regional metrics |

## Fetch-catalogue fields not fetched

These 66 keys are in the public fetch catalogue (274 keys) but were left out of the runs
above, so their status in Lleida is not known. Three kinds: keys whose catalogue coverage is
Andorra only (airspace, E-PRTR industrial and waste, nationality counts; one of them,
`nearest_industrial_facility_distance_m`, was tried and refused), detail attributes of things
already measured (operators, voltage classes, turbine heights, Natura 2000 counts), and the
remaining Barcelona street fields.

| Key | Layer | Unit | Catalogue coverage | Description |
|---|---|---|---|---|
| `airspace_lower_limit` | hazards | — | AD | Lower vertical limit of the volume behind airspace_type, with unit and reference, for example "0 M AGL" or "0 FT AMSL". |
| `airspace_name` | hazards | — | AD | Name of the most restrictive airspace volume at the point (the one behind airspace_type), for example "CTR BARCELONA". |
| `airspace_type` | hazards | — | AD | Most restrictive airspace class at the point from the ENAIRE UAS zones: prohibited, restricted, temporarily_segregated, temporary_reserved, aerodrome, ctr, atz, fiz, … |
| `airspace_upper_limit` | hazards | — | AD | Upper vertical limit of the volume behind airspace_type, with unit and reference, for example "900 M AGL" or "7500 FT AMSL". |
| `critical_habitat_species` | hazards | — | AD, ES, EU | JSON list of up to 10 species the Natura 2000 site containing the point (or nearest within 1 km) is designated for, best population class first: name, group, annex (II … |
| `hazardous_waste_facilities_within_10km_count` | industrial | — | AD | Number of E-PRTR hazardous waste installations (5(a)) within 10 km of the point. |
| `industrial_facilities_within_10km_count` | industrial | — | AD | Number of E-PRTR industrial facilities within 10 km of the point. |
| `industrial_facilities_within_1km_count` | industrial | — | AD | Number of E-PRTR industrial facilities within 1 km of the point. |
| `industrial_facilities_within_5km_count` | industrial | — | AD | Number of E-PRTR industrial facilities within 5 km of the point. |
| `intersects_restricted_airspace` | hazards | — | AD | True when the point lies in a prohibited, restricted, temporarily segregated or temporary reserved airspace volume of the Spanish AIP, as published by ENAIRE in its UAS … |
| `landfill_facilities_within_10km_count` | industrial | — | AD | Number of E-PRTR landfills (5(d)) within 10 km of the point. |
| `max_hv_line_voltage_class_within_5km` | energy | — | AD, ES-CT | Voltage band of the highest-voltage tagged OSM power line within 5 km (380_400kv, 220kv, 110_150kv, 66kv). |
| `mean_wind_speed_160m_ms` | energy | m/s | EU | Global Wind Atlas v4 (DTU / World Bank), 250 m, long-term mean. Mean annual wind speed at 160 m, m/s, interpolated. |
| `nearest_gas_pipeline_operator` | energy | — | AD, ES-CT | Operator tag of the nearest OSM gas pipeline (the one behind nearest_gas_pipeline_distance_m). |
| `nearest_gas_pipeline_type` | energy | — | AD, ES-CT | OSM usage=* of the nearest gas pipeline (transmission, distribution...). |
| `nearest_gas_storage_distance_m` | energy | m | AD, ES-CT | Straight-line distance to the nearest OSM gas storage: a gasometer, or a storage tank holding gas, LNG or propane, at most 50 km away. |
| `nearest_hazardous_waste_facility_distance_m` | industrial | m | AD | Distance in metres to the nearest hazardous waste recovery or disposal installation, E-PRTR activity 5(a) (the closest analogue to a US RCRA treatment, storage and … |
| `nearest_hv_line_circuits` | energy | — | AD, ES-CT | Number of circuits tagged on the nearest high-voltage OSM power line. |
| `nearest_hv_line_voltage_basis` | energy | — | AD, ES-CT | How far the voltage of the nearest high-voltage OSM line can be trusted: tagged, or untagged_line_nearer when a line with no voltage tag runs closer than the tagged … |
| `nearest_hv_line_voltage_class` | energy | — | AD, ES-CT | Voltage band of the nearest high-voltage OSM power line (the line behind nearest_hv_line_distance_m): 380_400kv, 220kv, 110_150kv, 66kv or below_66kv. |
| `nearest_industrial_facility_activity` | industrial | — | AD | Main activity sector of the nearest E-PRTR facility with its activity code, for example Production and processing of metals (2.(f)). |
| `nearest_industrial_facility_distance_m` | industrial | m | AD | Straight-line distance in metres to the nearest E-PRTR industrial facility (power, metals, minerals, chemicals, waste, paper, livestock, food and other plants). |
| `nearest_industrial_facility_name` | industrial | — | AD | Name of the nearest E-PRTR industrial facility. |
| `nearest_landfill_facility_distance_m` | industrial | m | AD | Distance in metres to the nearest landfill, E-PRTR activity 5(d). |
| `nearest_lng_terminal_distance_m` | energy | m | AD, ES-CT | Straight-line distance to the nearest LNG terminal: the OGIM v2.7 register where available (EU, Andorra), otherwise the nearest OpenStreetMap LNG storage tank … |
| `nearest_natura2000_bird_species_count` | hazards | — | AD, ES, EU | Of the listed species of the nearest (or containing) Natura 2000 site, how many are birds. |
| `nearest_natura2000_habitat_type_count` | hazards | — | AD, ES, EU | Number of Habitats Directive Annex I habitat types listed for the nearest (or containing) Natura 2000 site with significant presence (representativity A, B or C; … |
| `nearest_natura2000_priority_habitat_count` | hazards | — | AD, ES, EU | How many of the significant habitat types of the nearest (or containing) Natura 2000 site are priority habitat types (marked * in Annex I, in danger of disappearing). |
| `nearest_natura2000_top_habitats` | hazards | — | AD, ES, EU | The up to five significant habitat types with the largest cover in the nearest (or containing) Natura 2000 site, as "code name (hectares)", priority types marked with *. |
| `nearest_oil_pipeline_operator` | energy | — | AD, ES-CT | Operator tag of the nearest OSM oil pipeline. |
| `nearest_oil_pipeline_product` | energy | — | AD, ES-CT | Product of the nearest OSM oil pipeline (the one behind nearest_oil_pipeline_distance_m): oil (crude or products) or fuel. |
| `nearest_power_plant_operator` | energy | — | AD, ES-CT | Operator tag of the nearest OSM power plant (the one behind nearest_power_plant_distance_m). |
| `nearest_registered_fuel_station_distance_m` | industrial | m | AD | Straight-line distance in metres to the nearest registered road fuel station, a proxy for nearby underground fuel tanks. |
| `nearest_registered_fuel_station_name` | industrial | — | AD | Brand and municipality of the nearest registered road fuel station. |
| `nearest_substation_status` | energy | — | AD, ES-CT | Lifecycle status of the nearest OSM substation (existing, planned or disused), read from construction:power, proposed:power, disused:power and power=construction or … |
| `nearest_transformer_primary_voltage_kv` | energy | kV | AD, ES-CT | Primary (high side) voltage in kV of the nearest high-voltage OSM transformer. |
| `nearest_transformer_rating_mva` | energy | MVA | AD, ES-CT | Rating in MVA of the nearest high-voltage OSM transformer (rating tag, kVA converted). |
| `nearest_transformer_secondary_voltage_kv` | energy | kV | AD, ES-CT | Secondary (low side) voltage in kV of the nearest high-voltage OSM transformer. |
| `nearest_urban_wastewater_facility_distance_m` | industrial | m | AD | Distance in metres to the nearest urban waste-water treatment plant, E-PRTR activity 5(f), at least 100,000 population equivalents. |
| `nearest_utility_solar_facility_capacity_mw` | energy | MW | AD, ES-CT | Declared capacity in MW of the nearest utility-scale OSM solar facility (its plant:output:electricity or generator:output:electricity tag). |
| `nearest_waste_facility_activity` | industrial | — | AD | E-PRTR waste activity of the nearest waste facility, for example 'Landfills (5.(d))'. |
| `nearest_waste_facility_distance_m` | industrial | m | AD | Distance in metres to the nearest any E-PRTR waste facility (activities 5(a)-5(e) and the older EPER 5.x codes; waste-water plants excluded). |
| `nearest_waste_facility_name` | industrial | — | AD | Name of the nearest E-PRTR waste facility (behind nearest_waste_facility_distance_m). |
| `nearest_waste_incinerator_distance_m` | industrial | m | AD | Distance in metres to the nearest non-hazardous waste incinerator, E-PRTR activity 5(b). |
| `nearest_wind_project_capacity_mw` | energy | MW | AD, ES-CT | Capacity in MW of the nearest OSM wind project: the sum of the output tags of turbines within 1 km of each other (a wind farm), or a single turbine or plant. |
| `nearest_wind_turbine_hub_height_m` | energy | m | AD, ES-CT | Hub height in metres of the nearest OSM wind turbine (its height tag, which is the tower/hub height for turbines). |
| `nearest_wind_turbine_total_height_m` | energy | m | AD, ES-CT | Total (tip) height in metres of the nearest OSM wind turbine: hub height plus half the rotor diameter. |
| `oil_pipelines_within_5km_count` | energy | — | AD, ES-CT | Number of OSM oil or fuel pipeline ways within 5 km of the point. |
| `osm_grid_search_radius_m` | energy | m | AD, ES-CT | Search radius in metres behind the OSM grid count fields (high-voltage lines, substations, gas and oil pipelines within 5 km). |
| `pipelines_radius_m` | energy | m | AD, ES-CT | Search radius in metres of gas_pipelines_within_5km_count and oil_pipelines_within_5km_count. |
| `population_andorran` | demographics | people | AD | Residents with Andorran nationality. |
| `population_french` | demographics | people | AD | Residents with French nationality. |
| `population_other_foreign` | demographics | people | AD | Residents with a foreign nationality other than French or Portuguese. |
| `population_portuguese` | demographics | people | AD | Residents with Portuguese nationality. |
| `rcra_tsd_facilities_within_radius_count` | industrial | — | AD | Number of E-PRTR hazardous waste installations (activity 5(a)) within 8 km of the point: the EU analogue of US RCRA treatment, storage and disposal facilities. |
| `registered_fuel_stations_within_1km_count` | industrial | — | AD | Number of registered road fuel stations within 1 km of the point, a proxy for underground fuel tank density. |
| `special_use_airspace_type` | hazards | — | AD | Most restrictive special-use airspace class at the point, from the ENAIRE UAS zones: prohibited, restricted, temporarily_segregated or temporary_reserved. |
| `street_noise_ln_db` | environment | dB | ES-CT | Night road noise (Ln) at Barcelona street façades, as the City's 2017 dB(A) bands: at a point, along a named street, or the share of an area's street length at 55 dB or … |
| `street_pm10_ugm3` | environment | ug/m3 | ES-CT | Annual mean PM10 at Barcelona street level, as the City's 2024 bands in ug/m3: at a point, along a named street, or the share of an area's street length at 20 or more … |
| `street_pm25_ugm3` | environment | ug/m3 | ES-CT | Annual mean PM2.5 at Barcelona street level, as the City's 2024 bands in ug/m3: at a point, along a named street, or the share of an area's street length at 10 or more … |
| `substations_radius_m` | energy | m | AD, ES-CT | Search radius in metres of substations_within_5km_count. |
| `urban_wastewater_facilities_within_10km_count` | industrial | — | AD | Number of E-PRTR urban waste-water plants (5(f)) within 10 km of the point. |
| `waste_facilities_within_10km_count` | industrial | — | AD | Number of E-PRTR waste facilities within 10 km of the point. |
| `waste_facilities_within_1km_count` | industrial | — | AD | Number of E-PRTR waste facilities within 1 km of the point. |
| `waste_facilities_within_5km_count` | industrial | — | AD | Number of E-PRTR waste facilities within 5 km of the point. |
| `waste_incinerators_within_10km_count` | industrial | — | AD | Number of E-PRTR non-hazardous waste incinerators (5(b)) within 10 km of the point. |

## Refused fields

These keys are in the full catalogue (and in presets such as `connectivity_read`,
`solar_siting`, `climate_normals_read`, `housing_read`, `popwater_read`, `building_lookup`,
`zoning_read`), but `locatan_fetch` refused them for this account with HTTP 403
`licence_restricted`. They were requested once, at Lleida centre.

| Group | Keys | Answer |
|---|---|---|
| Parcel (paid) | `parcel_area_m2`, `cadastral_reference` | "Paid fields are available via /v1/enrich" (€0.25 per parcel) |
| Cadastre | `cadastral_land_class`, `cadastral_use` | "not available to this caller (licensed: use /v1/enrich)" |
| Climate normals | `precip_normal_mm_year`, `temp_mean_annual_c`, `rh_mean_annual_pct`, `days_tmax_above_32c_year`, `days_tmin_below_0c_year`, `snow_cover_days_year` | same |
| Solar (PVGIS) | `solar_ghi_kwh_m2_year`, `solar_dni_kwh_m2_year`, `pv_specific_yield_kwh_kwp_year`, `pv_capacity_factor_pct`, `pv_optimal_tilt_deg`, `grading_difficulty_class` | same |
| Wind direction | `prevailing_wind_direction_100m_cardinal`, `near_surface_wind_speed_annual_mean_ms` | same |
| Broadband and mobile | `fibre_ftth_coverage_pct`, `fixed_1gbps_coverage_pct`, `mobile_4g_coverage_pct`, `mobile_5g_coverage_pct`, `fixed_broadband_download_mbps`, `fixed_broadband_upload_mbps`, `mobile_broadband_download_mbps` | same |
| Local roads | `nearest_road_distance_m`, `nearest_road_name`, `nearest_road_class`, `nearest_road_surface` | same |
| Population grid and water bodies | `population_within_1km`, `residential_context_1km`, `housing_units_within_1km`, `nearest_waterbody_name`, `intersects_wetland` | same |
| Buildings | `primary_building_footprint_sqm`, `buildings_within_100m_count` | same |
| Listings market | `active_listings_sale_count_1km`, `median_ask_sale_eur_m2_1km`, `median_ask_rent_eur_month_1km`, `new_build_promotions_2km_count`, `active_auctions_in_municipality_count` | same |
| Other hazards and context | `nearest_protected_area_distance_m`, `nearest_industrial_facility_distance_m`, `in_karst_area`, `soil_shrink_swell_class`, `pm25_annual_mean_ugm3` | same |

Consequences for the report: solar is one municipality figure (`solar_mj_m2_year`), climate is
two municipality figures (`temp_avg_c`, `rainfall_mm_year`), and there is no broadband data.
If these matter, ask the Locatan mentor to open them for the hackathon key.

## Presets

A preset is a named field list passed to `locatan_fetch` as `preset`. Presets do not count
toward the 50-field limit. They were not called in this run; every field was requested by key.

- In the public fetch catalogue: `europe_site_read` (10 fields: land cover, 100-year flood
  depth, wind, elevation, slope, seismic, Natura 2000, road and grid distances), `land_read`
  (12 fields: terrain, land cover, coast and water distance, municipality, comarca),
  `soil_read` (6 SoilGrids fields).
- In the full catalogue (24 in total), also: `hazards_read`, `wildfire_underwrite`,
  `protected_industrial_read`, `places_read`, `power_read`, `grid_market_read`,
  `connectivity_read`, `climate_normals_read`, `solar_siting`, `wind_siting`, `soil_eu_read`,
  `soil_water_read`, `dams_karst_read`, `popwater_read`, `building_lookup`, `housing_read`,
  `affordability_read`, `air_quality_read`, `waste_contamination_read`, `zoning_read`,
  `parcel_read`, `street_exposure_read`. Several contain refused fields, so they may fail as a
  whole for this account. Test a preset before relying on it.

## Proximity sets

From `catalog://overview`. `locatan_proximity` takes `op` (nearest, distance, screen,
labor_shed), an origin and a set. Straight-line mode is free; driving costs €0.02 per call.

Only two sets are enabled. Tested from Lleida centre:

- `@airports`, n=1: `ok`, Aeroport Lleida-Alguaire (ILD), 12,502 m.
- `@airports`, n=2: `out_of_coverage` ("the extract cannot establish the full nearest result set").
- `@substations`, n=1: `no_provider` ("members are not loaded on this server").

| Set | Enabled | Description | Jurisdictions | Source id | Fetch field to use instead |
|---|---|---|---|---|---|
| `@airports` | yes | Mapped IATA-tagged aerodromes; not proof of scheduled service | ES-CT, AD | osm_pois | `nearest_airport_distance_m` |
| `@ports` | yes | Mapped ports and ferry terminals; not proof of cargo handling | ES-CT, AD | osm_pois | `nearest_port_distance_m` (out of coverage in Lleida) |
| `@banks` | no | Bank branches (OSM amenity=bank) | ES-CT, AD | osm_pois | `nearest_bank_distance_m` |
| `@bars` | no | Bars and pubs | ES-CT, AD | osm_pois | `nearest_bar_distance_m` |
| `@cafes` | no | Cafes | ES-CT, AD | osm_pois | `nearest_cafe_distance_m` |
| `@fire_stations` | no | Fire stations | ES-CT, AD | osm_pois | `nearest_fire_station_distance_m` |
| `@fuel_stations` | no | Fuel stations | ES-CT, AD | osm_pois | `nearest_fuel_station_distance_m` |
| `@grocery_stores` | no | Supermarkets and grocery shops | ES-CT, AD | osm_pois | `nearest_grocery_store_distance_m` |
| `@hospitals` | no | Hospitals (OSM) | ES-CT, AD | osm_pois | none |
| `@industrial_facilities` | no | E-PRTR industrial facilities in Spain | ES | eea_eprtr | none (refused) |
| `@lodging` | no | Hotels, hostels, guest houses, tourist apartments | ES-CT, AD | osm_pois | `nearest_lodging_distance_m` |
| `@pharmacies` | no | Pharmacies | ES-CT, AD | osm_pois | `nearest_pharmacy_distance_m` |
| `@piezometers` | no | ACA piezometers with a recent groundwater reading | ES-CT | aca_water_stations | none |
| `@power_plants` | no | Power plants and generators of 1 MW or more | ES-CT, AD | osm_power | `nearest_power_plant_distance_m` |
| `@rail` | no | Rail, metro and tram stations (buses excluded) | ES-CT, AD | osm_pois | `nearest_rail_line_distance_m` (line, not station) |
| `@registered_fuel_stations` | no | Road fuel stations in the MINETUR registry | ES-CT | minetur_fuel | none |
| `@restaurants` | no | Restaurants | ES-CT, AD | osm_pois | `nearest_restaurant_distance_m` |
| `@river_gauges` | no | ACA river gauges (Catalonia internal basins, not the Ebro basin) | ES-CT | aca_water_stations | none |
| `@schools` | no | Schools | ES-CT, AD | osm_pois | `nearest_school_distance_m` |
| `@shopping_centres` | no | Shopping centres (OSM shop=mall) | ES-CT, AD | osm_pois | `nearest_shopping_centre_distance_m` |
| `@substations` | no | Grid substations; voltage and name often missing | ES-CT, AD | osm_power | `nearest_substation_distance_m` |
| `@urban_areas` | no | Municipalities with 20,000+ residents (polygons) | ES-CT, AD | osm_units | none |
| `@wastewater_plants` | no | ACA wastewater treatment plants | ES-CT | aca_water_stations | none |

There is no hospital or train-station distance through either route today.

## Things that will bite

- `distance_to_water_km` is a municipality value (0.6 km for all of Lleida). Use
  `water_distance_m` for the plot.
- `rainfall_mm_year`, `solar_mj_m2_year` and `temp_avg_c` are one station-based value for the
  municipality, for the single year 2025, not climate normals.
- `crime_rate_permille` is labelled census tract but returned the same 64.25 in both tracts;
  treat it as a police-area value.
- `wildfire_high_risk_municipality` is `true` for the whole of Lleida while
  `wildfire_static_risk_class` is `low` at both points. Use the static class for a plot rule.
- `seismic_pga_g` (IGN 2015) and `seismic_pga_eshm20_g` (ESHM20) differ by about a factor of
  three by design. Pick one; IGN is the Spanish reference.
- `grid_capacity_available_mw` jumps from 0 MW to 73.7 MW between the two points because the
  nearest CNMC node changes (LLEIDA to LLEIDA EST). It describes a node, not the plot, and CNMC
  calls it informative only.
- The nearest OSM substation has no name, voltage, operator or type tag: those four fields are
  `absent`. Only the distance is usable.
- `declared_rent_reference` returns an object with a yearly series (2011 to 2024), not a
  number. Read `value.points[0].median_eur_per_m2_month`.
- The ground hazard fields (landslide, rockfall, collapse) are `out_of_coverage`: the ICGC
  1:25,000 hazard sheet for Lleida is not published.
- Polygons are not accepted by `locatan_fetch`. For a plot, sample points inside the polygon
  and aggregate (min, max, mean), as REPORT_SPEC already assumes. Point-grain fields change
  between samples; municipality and tract fields do not, so fetch those once.
