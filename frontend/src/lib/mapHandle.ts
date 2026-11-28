import type { Map } from 'maplibre-gl'
import type { Place } from './geocode'

/** The live MapLibre map (set by MapView), for UI outside the map such as the zoom menu. */
export const mapHandle: { current: Map | null } = { current: null }

/** Zoom the map opens at; the zoom readout shows 100% here. */
export const START_ZOOM = 17.5

const SEARCH_FLY_MS = 1500

/**
 * Moves the camera to a picked search result, once. Called from the pick action only
 * (never from an effect), so the map stays free to pan and zoom afterwards.
 */
export function flyToPlace({ lng, lat, bbox, zoom }: Place) {
  const map = mapHandle.current
  if (!map) return
  map.stop()
  if (bbox && (bbox[2] - bbox[0] > 1e-5 || bbox[3] - bbox[1] > 1e-5)) {
    map.fitBounds(bbox, { padding: 80, maxZoom: 18, duration: SEARCH_FLY_MS })
  } else {
    // Towns and postcodes without an outline stop wider than street-level results.
    map.flyTo({ center: [lng, lat], zoom: Math.min(zoom, 17), duration: SEARCH_FLY_MS })
  }
}
