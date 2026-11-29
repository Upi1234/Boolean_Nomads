import { area, centroid, length, lineString, polygon } from '@turf/turf'
import type { Feature, FeatureCollection, Geometry, Polygon } from 'geojson'

/* Analysis flow data. The results themselves come from the backend (lib/api.ts), one set per
   report: nothing here invents a figure. */

export type CharacteristicId = 'terrain' | 'elevation' | 'flood' | 'electricity' | 'water' | 'road' | 'land' | 'protected'
/** 'unknown' = no data (Locatan had nothing, or the team has not filled it in): never a pass. */
export type ResultStatus = 'good' | 'look' | 'flag' | 'unknown'

export interface Characteristic {
  id: CharacteristicId
  title: string
  /** Configure card copy. */
  description: string
  source: string
  defaultSelected: boolean
  /** Generating card: what is being read while this one is analysed. */
  analysingHint: string
  /** Generating card skeleton bar widths (px), from board 3. */
  skeleton: [number, number]
}

/** Configure order (board 2). Titles and sources match what the backend really reads
 *  (backend/app/characteristics.py). */
export const CHARACTERISTICS: Characteristic[] = [
  { id: 'terrain', title: 'Terrain & slope', description: 'How steep the land is and where', source: 'ICGC · 2 m terrain model', defaultSelected: true, analysingHint: 'Slope model', skeleton: [140, 80] },
  { id: 'elevation', title: 'Elevation', description: 'Height range across the plot', source: 'ICGC · 2 m terrain model', defaultSelected: true, analysingHint: 'Height range', skeleton: [120, 70] },
  { id: 'flood', title: 'Flood risk', description: 'River flood zones, 10 to 500-year', source: 'MITECO SNCZI · JRC flood maps', defaultSelected: true, analysingHint: 'Flood zones', skeleton: [150, 80] },
  { id: 'electricity', title: 'Electricity supply', description: 'Nearest substation and high-voltage line', source: 'OpenStreetMap · CNMC', defaultSelected: true, analysingHint: 'Nearest substation', skeleton: [110, 80] },
  { id: 'water', title: 'Water & sewer', description: 'Network on adjacent streets', source: 'Not open data · ask the town hall', defaultSelected: false, analysingHint: 'Network on adjacent streets', skeleton: [150, 80] },
  { id: 'road', title: 'Main road access', description: 'Nearest main road and railway', source: 'OpenStreetMap', defaultSelected: true, analysingHint: 'Nearest main road', skeleton: [130, 70] },
  { id: 'land', title: 'Land cover', description: 'What covers the land today (not the planning class)', source: 'ICGC · land cover map 2024', defaultSelected: false, analysingHint: 'Land cover map', skeleton: [140, 90] },
  { id: 'protected', title: 'Protected areas', description: 'Natura 2000 sites in and near the plot', source: 'EEA · Natura 2000', defaultSelected: false, analysingHint: 'Natura 2000', skeleton: [130, 80] },
]

export const charById = (id: CharacteristicId) => CHARACTERISTICS.find((c) => c.id === id)!
/** Ticked when an analysis starts. Water & sewer and Land cover are off: without values from the
 *  team they always come back "No data", which would keep every verdict below "Meets all criteria". */
export const DEFAULT_SELECTED = CHARACTERISTICS.filter((c) => c.defaultSelected).map((c) => c.id)

/** Order the generator works through (board 3: electricity is "3 of 7"). */
export const ANALYSIS_ORDER: CharacteristicId[] = ['terrain', 'flood', 'electricity', 'water', 'road', 'land', 'elevation', 'protected']
/** "All" order in the results list (board 4 order, before sorting by risk). */
export const RESULTS_ORDER: CharacteristicId[] = ['terrain', 'water', 'electricity', 'flood', 'elevation', 'road', 'land', 'protected']


/* ---------- Building intent (step 3) ---------- */

/** House types (selectable cards). The backend judges one or two homes as a house, a small
 *  block with slightly stricter thresholds. */
export const INTENTS = [
  { id: 'single-family', title: 'Single-family', description: 'One detached home' },
  { id: 'semi-detached', title: 'Semi-detached', description: 'Two homes sharing a wall' },
  { id: 'small-block', title: 'Small block', description: 'A few flats in one building' },
] as const
export type IntentId = (typeof INTENTS)[number]['id']

export const FLOORS = [1, 2, 3] as const
export type Floors = (typeof FLOORS)[number]

/** Approximate footprint slider range (m²). */
export const FOOTPRINT_MIN = 60
export const FOOTPRINT_MAX = 400
export const FOOTPRINT_STEP = 10

/* ---------- Results (from the backend: POST /api/projects/{id}/results) ---------- */

/** A cited figure behind a card (backend Measurement), for the sources list. */
export interface Measurement {
  key: string
  provider: string
  label: string
  value: unknown
  unit: string | null
  status: 'ok' | 'absent' | 'out_of_coverage' | 'failed' | 'licence_restricted'
  source: string | null
  source_url: string | null
  licence: string | null
  dataset_vintage: string | null
  confidence: string | null
  notes: string | null
}

export interface Result {
  id: CharacteristicId
  status: ResultStatus
  /** Card line, e.g. "Substation 3.7 km · 220 kV line 722 m". */
  summary: string
  /** Detail panel. */
  metric: string
  metricCaption: string
  meaning: string
  rows: [string, string][]
  sourceLine: string
  measurements: Measurement[]
  layer: ResultLayer | null
  /** The team's criteria this card was judged by, in words (backend criteria.text). Empty on
   *  reports made before criteria existed. Never a planning or legal rule. */
  criteria: string
}

export type Results = Partial<Record<CharacteristicId, Result>>

/* ---------- The team's criteria (backend app/criteria.py, models.Criteria) ---------- */

/** One threshold the team can change, with its default for the chosen house type. */
export interface CriterionDef {
  key: string
  characteristic: CharacteristicId
  label: string
  unit: '%' | 'm'
  min: number
  max: number
  step: number
  default: number
  help: string | null
}

/** GET /api/criteria/defaults?intent=… */
export interface CriteriaDefaults {
  intent: IntentId
  thresholds: CriterionDef[]
  /** [good up to, red flag above]: the red flag can't be lower than the good threshold. */
  pairs: [string, string][]
  dealbreakers: CharacteristicId[]
  /** Characteristics that never give a pass or a red flag, so can't be deal-breakers. */
  notDealbreakers: CharacteristicId[]
}

/** The team's overrides (backend models.Criteria): only what differs from the defaults.
 *  dealbreakers null = the default list. */
export interface TeamCriteria {
  thresholds: Record<string, number>
  dealbreakers: CharacteristicId[] | null
}

export const emptyCriteria = (): TeamCriteria => ({ thresholds: {}, dealbreakers: null })

/* ---------- The team's answers per card (backend fields.TEAM_FIELDS; the cards read them) ---------- */

export interface TeamInput {
  key: string
  label: string
  /** Stored value -> words. Values are fixed by the backend (fields.TEAM_FIELDS). */
  choices: { value: string; label: string }[]
}

const CONNECTION = [
  { value: 'at_the_plot', label: 'At the plot' },
  { value: 'nearby', label: 'Nearby' },
  { value: 'none', label: 'None' },
]

/** What the team can answer on each card that needs it (data Locatan does not have). */
export const TEAM_INPUTS: Partial<Record<CharacteristicId, TeamInput[]>> = {
  water: [
    { key: 'team.water_connection', label: 'Water main', choices: CONNECTION },
    { key: 'team.sewer_connection', label: 'Sewer', choices: CONNECTION },
  ],
  road: [
    {
      key: 'team.road_access',
      label: 'Access to the plot',
      choices: [
        { value: 'paved', label: 'Paved road' },
        { value: 'unpaved', label: 'Unpaved track' },
        { value: 'none', label: 'No road' },
      ],
    },
  ],
  land: [
    {
      key: 'team.planning_class',
      label: 'Planning class',
      choices: [
        { value: 'urban', label: 'Urban' },
        { value: 'developable', label: 'Developable' },
        { value: 'rural', label: 'Rural' },
        { value: 'other', label: 'Other' },
      ],
    },
  ],
}

/** "12%", "2,000 m". */
export const fmtCriterion = (v: number, unit: string) => (unit === '%' ? `${v.toLocaleString('en-US')}%` : `${v.toLocaleString('en-US')} ${unit}`)

/** The value in use: the team's, or the default. */
export const criterionValue = (def: CriterionDef, team: TeamCriteria) => team.thresholds[def.key] ?? def.default

export const dealbreakersOf = (team: TeamCriteria, defaults: CriteriaDefaults) => team.dealbreakers ?? defaults.dealbreakers

/** What the backend would refuse, by threshold key, for the ticked characteristics only. */
export function criteriaErrors(defaults: CriteriaDefaults, team: TeamCriteria, ids: CharacteristicId[]): Record<string, string> {
  const byKey = new Map(defaults.thresholds.map((d) => [d.key, d]))
  const errors: Record<string, string> = {}
  for (const d of defaults.thresholds) {
    if (!ids.includes(d.characteristic)) continue
    const v = criterionValue(d, team)
    if (!Number.isFinite(v) || v < d.min || v > d.max) errors[d.key] = `Between ${fmtCriterion(d.min, d.unit)} and ${fmtCriterion(d.max, d.unit)}`
  }
  for (const [good, flag] of defaults.pairs) {
    const g = byKey.get(good)
    const f = byKey.get(flag)
    if (!g || !f || !ids.includes(f.characteristic) || errors[flag] || errors[good]) continue
    if (criterionValue(f, team) < criterionValue(g, team)) errors[flag] = `Can't be lower than the good threshold (${fmtCriterion(criterionValue(g, team), g.unit)})`
  }
  return errors
}

/** The overrides to send for these characteristics (others are kept with the report, not sent). */
export function criteriaFor(team: TeamCriteria, defaults: CriteriaDefaults | null, ids: CharacteristicId[]): TeamCriteria {
  const keep = (key: string) => {
    const d = defaults?.thresholds.find((x) => x.key === key)
    return d ? ids.includes(d.characteristic) : ids.some((id) => key.startsWith(`${id}.`))
  }
  return { thresholds: Object.fromEntries(Object.entries(team.thresholds).filter(([k]) => keep(k))), dealbreakers: team.dealbreakers }
}

/** The backend's verdict: fixed wording (CLAUDE.md rule 4), never "buildable". */
export interface ApiVerdict {
  level: 'all_met' | 'look_at' | 'dealbreaker_failed' | 'not_enough_data'
  label: string
  summary: string
}

const RISK: Record<ResultStatus, number> = { flag: 0, look: 1, unknown: 2, good: 3 }

/** Results list order: by status (risk first) or the plain report order. */
export function orderResults(ids: CharacteristicId[], byStatus: boolean, results: Results = {}) {
  const base = RESULTS_ORDER.filter((id) => ids.includes(id))
  const risk = (id: CharacteristicId) => RISK[results[id]?.status ?? 'unknown']
  return byStatus ? [...base].sort((a, b) => risk(a) - risk(b)) : base
}

/** Tab dot, Dashboard chip and plot list dot. */
export type VerdictLevel = 'good' | 'look' | 'flag' | 'nodata'

const LEVEL: Record<ApiVerdict['level'], VerdictLevel> = {
  all_met: 'good',
  look_at: 'look',
  dealbreaker_failed: 'flag',
  not_enough_data: 'nodata',
}

export const verdictLevelOf = (v: ApiVerdict | null | undefined): VerdictLevel | null => (v ? LEVEL[v.level] : null)

/** Wording follows the fixed verdicts in CLAUDE.md (never "buildable"). */
export const VERDICT_CHIP: Record<VerdictLevel | 'none', { label: string; dot: string; tint: string }> = {
  good: { label: 'Meets all criteria', dot: '#2E9E5B', tint: '#DDF2E5' },
  look: { label: 'Points to look at', dot: '#E3A008', tint: '#FDF1CF' },
  flag: { label: 'Deal-breaker failed', dot: '#D64545', tint: '#FBE3E3' },
  nodata: { label: 'Not enough data', dot: '#9E9E9E', tint: '#EDEDED' },
  none: { label: 'Not analysed yet', dot: '#BDBDBD', tint: '#E7E7E7' },
}

/** Verdict block of the report: the backend's label and counts, coloured by level. */
export function verdictView(v: ApiVerdict | null | undefined, error?: string | null) {
  if (!v) return { title: 'Not analysed', summary: error ?? 'No results yet', ...pick('none') }
  return { title: v.label, summary: v.summary, ...pick(LEVEL[v.level]) }
}

function pick(level: VerdictLevel | 'none') {
  const c = VERDICT_CHIP[level]
  return { tint: c.tint, dot: c.dot }
}

/* ---------- Plot geometry ---------- */

export type LngLat = [number, number]

export function plotPolygon(vertices: LngLat[]): Feature<Polygon> | null {
  if (vertices.length < 3) return null
  return polygon([[...vertices, vertices[0]]])
}

export function plotStats(vertices: LngLat[]) {
  const poly = plotPolygon(vertices)
  if (!poly) return null
  return {
    area: area(poly),
    perimeter: length(lineString(poly.geometry.coordinates[0]), { units: 'meters' }),
    center: centroid(poly).geometry.coordinates as LngLat,
  }
}

export const formatArea = (m2: number) => `${Math.round(m2).toLocaleString('en-US')} m²`
export const formatLength = (m: number) => `${Math.round(m).toLocaleString('en-US')} m`

/** "41.4149° N, 2.1043° E": where the drawn plot is, without guessing a place name. */
export const formatLngLat = ([lng, lat]: LngLat) =>
  `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lng).toFixed(4)}° ${lng >= 0 ? 'E' : 'W'}`

/** A drawn outline is never the surveyed plot: rounded to 2 significant figures, with "≈". */
export function formatDrawnArea(m2: number) {
  if (m2 <= 0) return '—'
  const step = 10 ** (Math.floor(Math.log10(m2)) - 1)
  return `≈ ${formatArea(Math.round(m2 / step) * step)}`
}

/* ---------- Result map layers (from the backend's result.layer) ---------- */

/**
 * Feature properties read by the map styles in lib/analysisMap.ts:
 * stroke / width / dashed for lines, fill / fillOpacity for polygons, pt for points.
 */
export interface LayerProps {
  stroke?: string
  width?: number
  opacity?: number
  dashed?: boolean
  fill?: string
  fillOpacity?: number
  pt?: 'pole' | 'dot'
}

export interface ResultLayer {
  features: FeatureCollection<Geometry, LayerProps>
  /** HTML labels pinned to the map. */
  labels: { at: LngLat; kind: 'distance' | 'substation' | 'tag'; text: string }[]
}
