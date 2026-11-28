import { area, bbox, centroid, featureCollection, intersect, length, lineString, nearestPointOnLine, point, polygon } from '@turf/turf'
import type { Feature, FeatureCollection, Geometry, Polygon } from 'geojson'

/* Mock analysis data for the "Smart valley · Analysis flow" Paper boards. */

export type CharacteristicId = 'terrain' | 'elevation' | 'flood' | 'electricity' | 'water' | 'road' | 'land' | 'protected'
export type ResultStatus = 'good' | 'look' | 'flag'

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

/** Configure order (board 2). */
export const CHARACTERISTICS: Characteristic[] = [
  { id: 'terrain', title: 'Terrain & slope', description: 'How steep the land is and where', source: 'CNIG · MDT02', defaultSelected: true, analysingHint: 'Slope model', skeleton: [140, 80] },
  { id: 'elevation', title: 'Elevation', description: 'Height range and contour lines', source: 'CNIG · MDT02', defaultSelected: true, analysingHint: 'Height range', skeleton: [120, 70] },
  { id: 'flood', title: 'Flood risk', description: 'River and coastal flood zones', source: 'MITECO · SNCZI', defaultSelected: true, analysingHint: 'Flood zones', skeleton: [150, 80] },
  { id: 'electricity', title: 'Electricity supply', description: 'Nearest power line and substation', source: 'OpenStreetMap · estimate', defaultSelected: true, analysingHint: 'Nearest power line', skeleton: [110, 80] },
  { id: 'water', title: 'Water & sewer', description: 'Network on adjacent streets', source: 'Municipal data · to confirm', defaultSelected: true, analysingHint: 'Network on adjacent streets', skeleton: [150, 80] },
  { id: 'road', title: 'Road access', description: 'Paved access and its gradient', source: 'OpenStreetMap', defaultSelected: true, analysingHint: 'Access and gradient', skeleton: [130, 70] },
  { id: 'land', title: 'Land classification', description: 'Urban, buildable or rural land', source: 'Planning map · Generalitat', defaultSelected: true, analysingHint: 'Planning map', skeleton: [140, 90] },
  { id: 'protected', title: 'Protected areas', description: 'Natura 2000 and protected spaces', source: 'MITECO', defaultSelected: false, analysingHint: 'Natura 2000', skeleton: [130, 80] },
]

export const charById = (id: CharacteristicId) => CHARACTERISTICS.find((c) => c.id === id)!
export const DEFAULT_SELECTED = CHARACTERISTICS.filter((c) => c.defaultSelected).map((c) => c.id)

/** Order the generator works through (board 3: electricity is "3 of 7"). */
export const ANALYSIS_ORDER: CharacteristicId[] = ['terrain', 'flood', 'electricity', 'water', 'road', 'land', 'elevation', 'protected']
/** "All" order in the results list (board 4 order, before sorting by risk). */
export const RESULTS_ORDER: CharacteristicId[] = ['terrain', 'water', 'electricity', 'flood', 'elevation', 'road', 'land', 'protected']

/** Rough run time shown in the configure footer (7 → "about 20 s"). */
export const estimateSeconds = (n: number) => Math.max(5, Math.round((n * 3) / 5) * 5)

/* ---------- Building intent (step 3) ---------- */

/** House types (selectable cards). */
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

/* ---------- Results (mock, per characteristic) ---------- */

export interface Result {
  status: ResultStatus
  /** Card line, e.g. "Low-voltage line 38 m away". */
  summary: string
  /** Detail panel. */
  metric: string
  metricCaption: string
  meaning: string
  rows: [string, string][]
  sourceLine: string
}

export const RESULTS: Record<CharacteristicId, Result> = {
  terrain: {
    status: 'look',
    summary: 'Median 14% · 30% over 25%',
    metric: '14%',
    metricCaption: 'median slope across the plot',
    meaning: 'About a third of the plot is steeper than 25%. Expect retaining walls or a stepped foundation on the steep side.',
    rows: [
      ['Median slope', '14%'],
      ['Steeper than 25%', '30% of the plot'],
      ['Flattest area', 'South-west corner'],
    ],
    sourceLine: 'Source: CNIG · MDT02 elevation model · 2 m · 2024',
  },
  water: {
    status: 'look',
    summary: 'Network on adjacent street',
    metric: '≈ 6 m',
    metricCaption: 'to the water main on the adjacent street',
    meaning: 'The street seems to have water and sewer, but the municipal network map is not public. Ask the town hall to confirm before buying.',
    rows: [
      ['Water main', 'Adjacent street · estimate'],
      ['Sewer', 'Likely · to confirm'],
      ['Network map', 'Not public'],
    ],
    sourceLine: 'Source: Municipal data · to confirm · Nov 2026',
  },
  electricity: {
    status: 'good',
    summary: 'Low-voltage line 38 m away',
    metric: '38 m',
    metricCaption: 'to the nearest low-voltage line',
    meaning: 'A new connection is likely short and standard. The distributor must confirm capacity and the exact connection point.',
    rows: [
      ['Nearest line', 'Low voltage · 38 m'],
      ['Nearest substation', '0.9 km'],
      ['Distributor (area)', 'To confirm'],
    ],
    sourceLine: 'Source: OpenStreetMap power data · estimate · Nov 2026',
  },
  flood: {
    status: 'good',
    summary: 'Outside 100 and 500-year zones',
    metric: '0%',
    metricCaption: 'of the plot in a flood zone',
    meaning: 'The plot sits outside the 100 and 500-year flood zones. A flood study should not be needed for a building permit.',
    rows: [
      ['100-year zone', 'Outside'],
      ['500-year zone', 'Outside'],
      ['Nearest flood zone', '≈ 90 m south-west'],
    ],
    sourceLine: 'Source: MITECO · SNCZI flood maps · 2025',
  },
  elevation: {
    status: 'good',
    summary: '316–330 m · 14 m difference',
    metric: '14 m',
    metricCaption: 'height difference across the plot',
    meaning: 'A moderate height difference. Plan the house along the contour lines to keep earthworks small.',
    rows: [
      ['Lowest point', '316 m'],
      ['Highest point', '330 m'],
      ['Contour interval', '2 m'],
    ],
    sourceLine: 'Source: CNIG · MDT02 elevation model · 2024',
  },
  road: {
    status: 'good',
    summary: 'Paved road on south edge · 9%',
    metric: '9%',
    metricCaption: 'gradient of the paved access road',
    meaning: 'The plot touches a paved road on its south edge. A standard driveway is possible and the gradient suits construction trucks.',
    rows: [
      ['Access road', 'Paved · south edge'],
      ['Gradient', '9%'],
      ['Width', '≈ 5 m'],
    ],
    sourceLine: 'Source: OpenStreetMap · Nov 2026',
  },
  land: {
    status: 'good',
    summary: 'Urban land',
    metric: 'Urban',
    metricCaption: 'land classification',
    meaning: "Urban land allows a house, within the local plan's limits on height, setbacks and built area.",
    rows: [
      ['Class', 'Urban (sòl urbà)'],
      ['Zone', 'Residential · estimate'],
      ['Local plan', 'POUM · to confirm'],
    ],
    sourceLine: 'Source: Planning map · Generalitat de Catalunya · 2025',
  },
  protected: {
    status: 'good',
    summary: 'Outside Natura 2000',
    metric: '0%',
    metricCaption: 'of the plot in a protected area',
    meaning: 'No protected-area restrictions apply to the plot itself. Works near the park edge may still need a landscape report.',
    rows: [
      ['Natura 2000', 'Outside'],
      ['Nearest protected space', '≈ 120 m east'],
      ['Extra permits', 'Unlikely'],
    ],
    sourceLine: 'Source: MITECO · Natura 2000 · 2025',
  },
}

const RISK: Record<ResultStatus, number> = { flag: 0, look: 1, good: 2 }

/** Results list order: by status (risk first) or the plain report order. */
export function orderResults(ids: CharacteristicId[], byStatus: boolean) {
  const base = RESULTS_ORDER.filter((id) => ids.includes(id))
  return byStatus ? [...base].sort((a, b) => RISK[RESULTS[a].status] - RISK[RESULTS[b].status]) : base
}

export function verdict(ids: CharacteristicId[]) {
  const count = (s: ResultStatus) => ids.filter((id) => RESULTS[id].status === s).length
  const good = count('good')
  const look = count('look')
  const flag = count('flag')
  const summary = `${good} good · ${look} to look at · ${flag} red flag${flag === 1 ? '' : 's'}`
  // Fixed verdict wording (CLAUDE.md hard rule 4): never say or imply building is allowed.
  if (flag) return { title: 'Deal-breaker failed', summary, tint: '#FBE3E3', dot: '#D64545' }
  if (look) return { title: 'Meets criteria with points to look at', summary, tint: '#FDF1CF', dot: '#E3A008' }
  return { title: 'Meets all criteria', summary, tint: '#DDF2E5', dot: '#2E9E5B' }
}

/** Worst status among the results: drives the tab dot and the Dashboard chip. */
export type VerdictLevel = 'good' | 'look' | 'flag'

export function verdictLevel(ids: CharacteristicId[]): VerdictLevel {
  if (ids.some((id) => RESULTS[id].status === 'flag')) return 'flag'
  if (ids.some((id) => RESULTS[id].status === 'look')) return 'look'
  return 'good'
}

/** Tab dot + Dashboard chip. Wording follows the fixed verdicts in CLAUDE.md (never "buildable"). */
export const VERDICT_CHIP: Record<VerdictLevel | 'none', { label: string; dot: string; tint: string }> = {
  good: { label: 'Meets all criteria', dot: '#2E9E5B', tint: '#DDF2E5' },
  look: { label: 'Points to look at', dot: '#E3A008', tint: '#FDF1CF' },
  flag: { label: 'Deal-breaker failed', dot: '#D64545', tint: '#FBE3E3' },
  none: { label: 'Not analysed yet', dot: '#BDBDBD', tint: '#E7E7E7' },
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

/* ---------- Result map layers (mock geometry built around the drawn plot) ---------- */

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

/** Local metre frame around an origin (accurate enough at plot scale). */
function frame(origin: LngLat) {
  const mLat = 111_320
  const mLng = 111_320 * Math.cos((origin[1] * Math.PI) / 180)
  return {
    at: (dx: number, dy: number): LngLat => [origin[0] + dx / mLng, origin[1] + dy / mLat],
    toM: ([lng, lat]: LngLat): [number, number] => [(lng - origin[0]) * mLng, (lat - origin[1]) * mLat],
  }
}

function cubic(p0: number[], p1: number[], p2: number[], p3: number[], steps = 16) {
  const out: [number, number][] = []
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const u = 1 - t
    out.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ])
  }
  return out
}

const line = (coords: LngLat[], props: LayerProps) => lineString(coords, props) as Feature<Geometry, LayerProps>
const pt = (c: LngLat, props: LayerProps) => point(c, props) as Feature<Geometry, LayerProps>
const area_ = (ring: LngLat[], props: LayerProps) => polygon([[...ring, ring[0]]], props) as Feature<Geometry, LayerProps>

/** Electricity distance in the mock data; the line is placed so the map agrees with it. */
export const POWER_LINE_DISTANCE_M = 38

/**
 * Board 4: power line south of the plot, poles, a dashed distance line from the
 * plot's southern corner and a substation marker. Geometry is traced from the
 * board (pixels → metres, scaled to the drawn plot's width).
 */
function electricityLayer(plot: Feature<Polygon>, vertices: LngLat[]): ResultLayer {
  // Board plot: 340 px wide; its southern corner (780, 660) anchors the trace.
  const south = vertices.reduce((a, b) => (b[1] < a[1] ? b : a))
  const f = frame(south)
  const [w, , e] = bbox(plot)
  const widthM = f.toM([e, south[1]])[0] - f.toM([w, south[1]])[0]
  const s = Math.max(widthM, 10) / 340
  const px = (x: number, y: number) => f.at((x - 780) * s, -(y - 660) * s)

  // "M430 760 C 560 700, 760 760, 960 730 S 1120 690, 1200 700"
  const pts = [...cubic([430, 760], [560, 700], [760, 760], [960, 730]), ...cubic([960, 730], [1160, 700], [1120, 690], [1200, 700]).slice(1)]
  let lineCoords = pts.map(([x, y]) => px(x, y))
  let poles = [px(520, 728), px(660, 726), px(940, 733)]
  let substation = px(1133, 673)

  // Shift the trace along the plot→line direction so the gap is exactly the mock distance.
  const near = nearestPointOnLine(lineString(lineCoords), south, { units: 'meters' })
  const d = near.properties.dist ?? POWER_LINE_DISTANCE_M
  const [nx, ny] = f.toM(near.geometry.coordinates as LngLat)
  const len = Math.hypot(nx, ny) || 1
  const k = (POWER_LINE_DISTANCE_M - d) / len
  const shift = (c: LngLat): LngLat => {
    const [x, y] = f.toM(c)
    return f.at(x + nx * k, y + ny * k)
  }
  lineCoords = lineCoords.map(shift)
  poles = poles.map(shift)
  substation = shift(substation)
  const end = f.at(nx * (1 + k), ny * (1 + k))
  const mid = f.at((nx * (1 + k)) / 2, (ny * (1 + k)) / 2)

  return {
    features: featureCollection([
      line(lineCoords, { stroke: '#E8A900', width: 2.5 }),
      line([south, end], { stroke: '#1A1A1A', width: 1.5, dashed: true }),
      ...poles.map((c) => pt(c, { pt: 'pole' })),
      pt(end, { pt: 'pole' }),
      pt(south, { pt: 'dot' }),
    ]),
    labels: [
      { at: mid, kind: 'distance', text: `${POWER_LINE_DISTANCE_M} m to low-voltage line` },
      { at: substation, kind: 'substation', text: 'Substation · 0.9 km' },
    ],
  }
}

const SLOPE = [
  { fill: '#7CC49A', label: 'Flat' },
  { fill: '#E9D27A', label: 'Gentle' },
  { fill: '#EBA55E', label: 'Steep' },
  { fill: '#D96B6B', label: 'Very steep' },
]

export function resultLayer(id: CharacteristicId, vertices: LngLat[]): ResultLayer | null {
  const plot = plotPolygon(vertices)
  if (!plot) return null
  const [w, s, e, n] = bbox(plot)
  const f = frame([w, s])
  const [W, H] = f.toM([e, n])
  const empty: ResultLayer = { features: featureCollection([]), labels: [] }

  switch (id) {
    case 'electricity':
      return electricityLayer(plot, vertices)

    case 'terrain': {
      // Four slope bands south → north, clipped to the plot.
      const bands = SLOPE.map((c, i) => {
        const y0 = (H * i) / 4 - 2
        const y1 = (H * (i + 1)) / 4 + 2
        const band = polygon([[f.at(-20, y0 - 2), f.at(W + 20, y0 + 2), f.at(W + 20, y1 + 2), f.at(-20, y1 - 2), f.at(-20, y0 - 2)]])
        const clipped = intersect(featureCollection([plot, band]))
        return clipped ? ({ ...clipped, properties: { fill: c.fill, fillOpacity: 0.7 } } as Feature<Geometry, LayerProps>) : null
      }).filter((x): x is Feature<Geometry, LayerProps> => x !== null)
      return { features: featureCollection(bands), labels: [] }
    }

    case 'elevation': {
      // Contours every ~W/6 across the plot.
      const lines: Feature<Geometry, LayerProps>[] = []
      for (let i = 1; i <= 5; i++) {
        const y = (H * i) / 6
        lines.push(line([f.at(-15, y - 3), f.at(W * 0.35, y + 2), f.at(W * 0.7, y - 1), f.at(W + 15, y + 3)], { stroke: '#1A1A1A', width: 1, opacity: 0.55 }))
      }
      return {
        features: featureCollection(lines),
        labels: [
          { at: f.at(W + 18, (H * 1) / 6 + 3), kind: 'tag', text: '318 m' },
          { at: f.at(W + 18, (H * 5) / 6 + 3), kind: 'tag', text: '328 m' },
        ],
      }
    }

    case 'flood': {
      const ring = [f.at(-140, -60), f.at(-70, -75), f.at(-55, -120), f.at(-150, -140)]
      return {
        features: featureCollection([area_(ring, { fill: '#3B82F6', fillOpacity: 0.35, stroke: '#2563EB', width: 1.5 })]),
        labels: [{ at: f.at(-100, -100), kind: 'tag', text: '100-year flood zone' }],
      }
    }

    case 'water': {
      const y = -6
      return {
        features: featureCollection([
          line([f.at(-30, y), f.at(W + 30, y - 4)], { stroke: '#3A7BD5', width: 2.5, dashed: true }),
          pt(f.at(W / 2, y - 2), { pt: 'dot' }),
        ]),
        labels: [{ at: f.at(W + 32, y - 4), kind: 'tag', text: 'Water main · estimate' }],
      }
    }

    case 'road': {
      return {
        features: featureCollection([line([f.at(-40, -3), f.at(W / 2, -7), f.at(W + 40, -12)], { stroke: '#3D3D3D', width: 6, opacity: 0.85 })]),
        labels: [{ at: f.at(W + 42, -12), kind: 'tag', text: 'Paved road · 9%' }],
      }
    }

    case 'land':
      return { features: featureCollection([{ ...plot, properties: { fill: '#2E9E5B', fillOpacity: 0.22 } } as Feature<Geometry, LayerProps>]), labels: [{ at: centroid(plot).geometry.coordinates as LngLat, kind: 'tag', text: 'Urban land' }] }

    case 'protected': {
      const ring = [f.at(W + 120, -40), f.at(W + 260, -30), f.at(W + 250, H + 60), f.at(W + 110, H + 40)]
      return {
        features: featureCollection([area_(ring, { fill: '#D64545', fillOpacity: 0.12, stroke: '#D64545', width: 1.5, dashed: true })]),
        labels: [{ at: f.at(W + 180, H / 2), kind: 'tag', text: 'Collserola park' }],
      }
    }
  }
  return empty
}
