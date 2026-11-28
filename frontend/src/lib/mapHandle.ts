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

/* ---------- Left column inset ---------- */

/** Width of the left column and its slide timing (CSS uses the same values). */
export const LEFT_PANEL_W = 300
export const PANEL_MS = 220
export const PANEL_EASE = 'cubic-bezier(0.2, 0, 0, 1)'

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** JS version of cubic-bezier(x1, y1, x2, y2) for MapLibre's `easing` (t in 0..1). */
function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const bez = (t: number, a: number, b: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3
  return (x: number) => {
    if (x <= 0 || x >= 1) return x
    // Bisection on x(t); 20 steps is far below a pixel.
    let lo = 0
    let hi = 1
    let t = x
    for (let i = 0; i < 20; i++) {
      t = (lo + hi) / 2
      if (bez(t, x1, x2) < x) lo = t
      else hi = t
    }
    return bez(t, y1, y2)
  }
}
const panelEasing = cubicBezier(0.2, 0, 0, 1)

/**
 * Sets the map's left padding to the open column's width. The map itself stays full width under
 * the column, so the canvas never resizes while the column slides.
 * - 'animate': eases the padding with the column's slide (same duration and curve).
 * - 'still': changes the padding without moving anything on screen (a camera move follows).
 * - 'instant': no animation (tab switch, first paint, reduced motion).
 */
export function setLeftInset(map: Map, px: number, mode: 'animate' | 'still' | 'instant') {
  const { top = 0, bottom = 0, left = 0, right = 0 } = map.getPadding()
  const pad = { top, bottom, left, right }
  if (pad.left === px) return
  const padding = { ...pad, left: px }
  if (mode === 'animate' && !prefersReducedMotion()) {
    map.easeTo({ padding, duration: PANEL_MS, easing: panelEasing })
  } else if (mode === 'still') {
    // The coordinate that is on screen at the new padded centre becomes the centre.
    const { clientWidth: w, clientHeight: h } = map.getContainer()
    const x = px + (w - px - pad.right) / 2
    const y = pad.top + (h - pad.top - pad.bottom) / 2
    map.jumpTo({ center: map.unproject([x, y]), padding })
  } else {
    map.setPadding(padding)
  }
}
