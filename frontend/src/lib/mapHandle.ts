import type { Map } from 'maplibre-gl'

/** The live MapLibre map (set by MapView), for UI outside the map such as the zoom menu. */
export const mapHandle: { current: Map | null } = { current: null }

/** Zoom the map opens at; the zoom readout shows 100% here. */
export const START_ZOOM = 17.5
