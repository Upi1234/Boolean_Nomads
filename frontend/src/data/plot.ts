import { area, centroid, featureCollection, intersect, polygon } from '@turf/turf'
import type { Feature, FeatureCollection, Polygon, MultiPolygon } from 'geojson'

/** Demo site: Vallvidrera, Barcelona. */
export const START_CENTER: [number, number] = [2.1043, 41.4149]

export type SlopeClass = 'flat' | 'gentle' | 'steep' | 'very-steep'

export const SLOPE_COLORS: Record<SlopeClass, string> = {
  flat: '#7CC49A',
  gentle: '#E9D27A',
  steep: '#EBA55E',
  'very-steep': '#D96B6B',
}

/* ---------- Helpers ---------- */

// Local metre offsets (x = east, y = north) → [lng, lat]. Accurate enough at plot scale.
const M_PER_DEG_LAT = 111_320
const M_PER_DEG_LNG = 111_320 * Math.cos((START_CENTER[1] * Math.PI) / 180)
const ll = ([x, y]: [number, number]): [number, number] => [
  +(START_CENTER[0] + x / M_PER_DEG_LNG).toFixed(7),
  +(START_CENTER[1] + y / M_PER_DEG_LAT).toFixed(7),
]
const poly = <P extends object>(pts: [number, number][], props: P) => {
  const ring = pts.map(ll)
  return polygon([[...ring, ring[0]]], props)
}
type Area = Feature<Polygon | MultiPolygon>
const clipToPlot = <P extends object>(shape: Feature<Polygon>, props: P): Feature<Polygon | MultiPolygon, P> => {
  const clipped = intersect(featureCollection([plot, shape])) as Area | null
  if (!clipped) throw new Error('Overlay does not intersect the plot')
  return { ...clipped, properties: props }
}

/* ---------- Plot (5 corners, ~1,000 m²) ---------- */

export const plot = poly(
  [
    [-18, -14],
    [16, -17],
    [20, 8],
    [2, 19],
    [-17, 12],
  ],
  { name: 'Demo plot' },
)

export const plotAreaM2 = area(plot)
export const plotAreaLabel = `${Math.round(plotAreaM2).toLocaleString('en-US')} m²`
/** Top corner of the plot; the area label sits just above it. */
export const plotLabelAnchor = plot.geometry.coordinates[0][3] as [number, number]

/* ---------- Placeholder slope zones (bands clipped to the plot) ---------- */

const band = (yFrom: number, yTo: number) =>
  poly(
    [
      [-40, yFrom - 2],
      [40, yFrom + 2],
      [40, yTo + 2],
      [-40, yTo - 2],
    ],
    {},
  )

export const slopeZones: FeatureCollection<Polygon | MultiPolygon, { cls: SlopeClass }> = featureCollection([
  clipToPlot(band(-40, -6), { cls: 'flat' as SlopeClass }),
  clipToPlot(band(-6, 2), { cls: 'gentle' as SlopeClass }),
  clipToPlot(band(2, 10), { cls: 'steep' as SlopeClass }),
  clipToPlot(band(10, 40), { cls: 'very-steep' as SlopeClass }),
])

/* ---------- Placeholder best buildable zone ---------- */

export const bestZone = poly(
  [
    [-10, -11],
    [8, -13],
    [10, -3],
    [-8, -1],
  ],
  { name: 'Flattest area' },
)
export const bestZoneLabelAnchor = centroid(bestZone).geometry.coordinates as [number, number]

/* ---------- Placeholder protected-area overlap (east edge) ---------- */

export const protectedOverlap = clipToPlot(
  poly(
    [
      [12, -30],
      [40, -30],
      [40, 30],
      [15, 30],
    ],
    {},
  ),
  { name: 'Protected area overlap' },
)

/* ---------- Placeholder flood-risk zone (low south-west corner) ---------- */

export const floodZone = clipToPlot(
  poly(
    [
      [-40, -40],
      [-6, -40],
      [-9, -7],
      [-40, -4],
    ],
    {},
  ),
  { name: 'Flood risk' },
)
