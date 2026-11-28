import { booleanPointInPolygon } from '@turf/turf'
import type { Feature, MultiPolygon } from 'geojson'
import cataloniaJson from '../data/catalonia.json'

/** [west, south, east, north] */
export type BBox = [number, number, number, number]

/** Mainland Spain, Balearics and the Canary Islands. Search results outside it are dropped. */
export const SPAIN_BBOX: BBox = [-18.2, 27.6, 4.4, 43.9]

/** Land analysis works only inside Catalonia (demo scope). */
export const CATALONIA_BBOX: BBox = [0.15, 40.52, 3.34, 42.87]

/** Simplified Catalonia boundary (OSM relation 349053, ~400 m tolerance). */
export const CATALONIA = cataloniaJson as Feature<MultiPolygon>

/** Map pan limit: Spain plus ~1° of padding. */
export const MAP_MAX_BOUNDS: BBox = [SPAIN_BBOX[0] - 1, SPAIN_BBOX[1] - 1, SPAIN_BBOX[2] + 1, SPAIN_BBOX[3] + 1]
export const MAP_MIN_ZOOM = 5

/** Whole-country view, for when there is no plot to open on. */
export const SPAIN_VIEW = { center: [-3.7, 40.2] as [number, number], zoom: 5.5 }

export const inBBox = (lng: number, lat: number, [w, s, e, n]: BBox) =>
  lng >= w && lng <= e && lat >= s && lat <= n

export const isInSpain = (lng: number, lat: number) => inBBox(lng, lat, SPAIN_BBOX)

/**
 * The bbox check is quick and rules out most points. The polygon test then handles the
 * edges, where the bbox also takes in parts of Aragón, Valencia, France and Andorra.
 */
export function isInCatalonia(lng: number, lat: number): boolean {
  if (!inBBox(lng, lat, CATALONIA_BBOX)) return false
  return booleanPointInPolygon([lng, lat], CATALONIA)
}
