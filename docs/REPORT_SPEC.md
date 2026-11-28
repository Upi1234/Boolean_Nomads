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

| # | Section | Fill | Content |
|---|---|---|---|
| 0 | Header | CODE | Project name, date analysed, plot area, centroid coordinates, municipality, small static map of the polygon |
| 1 | Summary and criteria checklist | CODE + LLM | Verdict line ("Meets 7 of 9 criteria, 1 deal-breaker failed: flood risk"), then one row per rule: label, measured value + unit, condition, result mark, source. Two or three sentences of LLM prose under it |
| 2 | Location and plot | API | Jurisdictions, area, elevation range. Cadastral reference and land class only if an Enrich result is cached |
| 3 | Terrain | API + CODE | Elevation min / max / mean over the sample points, height difference, slope |
| 4 | Water and natural hazards | API | Flood (each return period available), wildfire, any other hazard field the catalogue has for ES |
| 5 | Climate | API | Temperature, precipitation, solar, wind: whatever the catalogue offers |
| 6 | Access and utilities | API | Straight-line distance to nearest substation and other proximity sets; connectivity fields |
| 7 | Surroundings | API | Land cover, protected areas, demographics, housing market fields (municipal values: label them "municipality", not "plot") |
| 8 | Planning and legal | TEAM | Empty box with the prompt: "Zoning class, buildability, setbacks, easements. Check with the ajuntament." Fixed disclaimer above it |
| 9 | Site visit | TEAM | Empty box with the prompt: "Access, views, noise, vegetation, neighbours, existing structures." |
| 10 | Strengths, risks, next checks | LLM | Three strengths, three risks, three next checks, each tied to a check or measurement by id |
| 11 | Sources | CODE | Table: figure, value, unit, source (linked), dataset vintage, confidence, status. One row per measurement used, including the unknown ones |

Sections 2 to 7: the final field list depends on `docs/locatan-fields.md`. A section whose
fields are all missing still renders, with "No data available from Locatan for this plot".

## Rendering rules

- Every number is a `<Figure>` component: value + unit, dotted underline, click opens a
  popover with source name (link), dataset vintage, confidence, and "n sample points" when aggregated.
- Aggregated values show as a range when min and max differ: "316 to 330 m".
- Unknown values render as a grey "no data" chip, never as 0 or a dash.
- Fixed disclaimer in section 8 and in the footer: "This report does not assess whether
  building is legally permitted. Planning status must be confirmed with the municipality."
- Footer: "Data: Locatan. Generated <date>. Project link: <url>".
- TEAM boxes are textareas on screen and plain text in print. Empty boxes print with their prompt in grey.

## LLM contract (`report.py`)

Input: JSON of `checks[]` (label, result, measured value with unit, condition) and section
measurements. Output: JSON `{summary, strengths[3], risks[3], next_checks[3]}`.
Prompt rules: use only the given values; do not introduce any number that is not in the
input; do not say whether building is allowed; plain English, no marketing tone.
After the call, reject the output and use the template fallback if it contains a digit
sequence that does not appear in the input.
