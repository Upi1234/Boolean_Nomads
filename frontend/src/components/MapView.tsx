import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { leftInsetOf, useApp } from '../store'
import { mapHandle, prefersReducedMotion, setLeftInset } from '../lib/mapHandle'
import { CATALONIA, MAP_MAX_BOUNDS, MAP_MIN_ZOOM } from '../lib/regions'
import { SOURCE_ATTRIBUTION, type SearchSource } from '../lib/geocode'
import { useAnalysisMap } from '../lib/analysisMap'
import { AnalysingOverlay } from './analysis/AnalysingOverlay'

// MapLibre v6 looks for its worker next to its own module URL, which Vite's bundle
// doesn't provide — without this, GeoJSON layers (plot, slope, zones) never render.
maplibregl.setWorkerUrl(workerUrl)

const style: StyleSpecification = {
  version: 8,
  sources: {
    satellite: {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 19,
      attribution: 'Imagery © Esri, Maxar, Earthstar Geographics, GIS User Community',
    },
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors',
    },
    'labels-places': {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 19,
      attribution: 'Labels © Esri',
    },
    'labels-streets': {
      type: 'raster',
      tiles: [
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
      ],
      tileSize: 256,
      maxzoom: 19,
      attribution: 'Labels © Esri',
    },
  },
  // Overlays (slope, plot, …) are added on load, so they always sit above these.
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#E5E7EB' } },
    { id: 'satellite', type: 'raster', source: 'satellite' },
    { id: 'osm', type: 'raster', source: 'osm', layout: { visibility: 'none' } },
    { id: 'labels-streets', type: 'raster', source: 'labels-streets' },
    { id: 'labels-places', type: 'raster', source: 'labels-places' },
  ],
}

/** The Catalonia outline shows only when zoomed out, to show where analysis is available. */
const BOUNDARY_MAX_ZOOM = 9

function attributionControl(sources: SearchSource[]) {
  return new maplibregl.AttributionControl({
    compact: true,
    customAttribution: sources.map((s) => SOURCE_ATTRIBUTION[s]),
  })
}

/** The map is always 2D and north-up: no rotation or tilt gestures. */
function disableRotation(map: maplibregl.Map) {
  map.dragRotate.disable()
  map.touchZoomRotate.disableRotation()
  map.touchPitch.disable()
  map.keyboard.disableRotation()
}

/** Overlays that are not analysis results: the Catalonia outline (where analysis is available).
 *  Plots and result layers come from the analysis flow (lib/analysisMap.ts). */
function addOverlays(map: maplibregl.Map) {
  map.addSource('catalonia', {
    type: 'geojson',
    data: CATALONIA,
    attribution: 'Boundary © OpenStreetMap contributors',
  })

  map.addLayer({
    id: 'catalonia-line',
    type: 'line',
    source: 'catalonia',
    maxzoom: BOUNDARY_MAX_ZOOM,
    layout: { 'line-join': 'round' },
    paint: { 'line-color': '#2F6BFF', 'line-width': 1.5, 'line-opacity': 0.85, 'line-dasharray': [3, 2] },
  })
}

/* ---------- MapView ---------- */

export function MapView() {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const [map, setMap] = useState<maplibregl.Map | null>(null)
  const [ready, setReady] = useState(false)

  const view = useApp((s) => s.view)
  const leftInset = useApp(leftInsetOf)
  const searchSources = useApp((s) => s.searchSources)
  const restoreView = useApp((s) => s.restoreView)
  const activeTabId = useApp((s) => s.activeTabId)

  useAnalysisMap(map, ready)

  // Create the map once. StrictMode runs mount → cleanup → mount in dev; the ref
  // guard plus remove() in cleanup ensure only one live map at a time.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    // Always flat and top-down (2D): no tilt, no rotation.
    // Opens on the active project's view (the demo plot on a first visit).
    // Panning is limited to Spain (+1°), since search covers only Spain.
    const { mapCenter, mapZoom } = useApp.getState()
    const m = new maplibregl.Map({
      container: containerRef.current,
      style,
      center: mapCenter,
      zoom: mapZoom,
      minZoom: MAP_MIN_ZOOM,
      maxBounds: MAP_MAX_BOUNDS,
      pitch: 0,
      bearing: 0,
      maxPitch: 0,
      // Added below, so search attributions can be swapped in later.
      attributionControl: false,
      // Lets the report take a snapshot of the plot (lib/snapshot.ts).
      canvasContextAttributes: { preserveDrawingBuffer: true },
    })
    mapRef.current = m
    mapHandle.current = m
    setMap(m)
    disableRotation(m)
    // A true metric scale (the zoom menu has no percentage: it would be relative to nothing).
    m.addControl(new maplibregl.ScaleControl({ unit: 'metric', maxWidth: 100 }), 'bottom-left')

    m.on('zoom', () => useApp.getState().setMapZoom(m.getZoom()))
    m.on('moveend', () => useApp.getState().setMapCenter(m.getCenter().toArray()))

    m.on('load', () => {
      addOverlays(m)
      setReady(true)
    })

    return () => {
      m.remove()
      mapRef.current = null
      mapHandle.current = null
      setMap(null)
      setReady(false)
    }
  }, [])

  // Attribution: map sources plus the geocoders that have been used.
  useEffect(() => {
    if (!map) return
    const ctrl = attributionControl(searchSources)
    // Bottom-left, beside the scale bar: bottom-right is taken by the Help button.
    map.addControl(ctrl, 'bottom-left')
    // Start collapsed to the (i) button so the credits don't run under the toolbar.
    map.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show')
    return () => {
      map.removeControl(ctrl)
    }
  }, [map, searchSources])

  // Search results fly the camera from the pick action itself (flyToPlace in lib/mapHandle),
  // never from an effect, so nothing re-centres the map after the user pans away.

  // Tab switch: put the map back exactly where the project was left.
  useEffect(() => {
    if (!map || !restoreView) return
    map.stop()
    map.jumpTo({ center: restoreView.center, zoom: restoreView.zoom })
  }, [map, restoreView])

  // Search pin: dark dot + name. Replaced by the next search, removed when drawing starts.
  const searchResult = useApp((s) => s.searchResult)
  useEffect(() => {
    if (!map || !searchResult) return
    const el = document.createElement('div')
    el.className = 'sv-search-pin'
    const dot = document.createElement('span')
    dot.className = 'sv-search-pin-dot'
    const label = document.createElement('span')
    label.className = 'sv-search-pin-label'
    label.textContent = searchResult.name
    el.append(dot, label)
    // Anchored on the dot's centre (6px in from the left edge).
    const marker = new maplibregl.Marker({ element: el, anchor: 'left', offset: [-6, 0] })
      .setLngLat([searchResult.lng, searchResult.lat])
      .addTo(map)
    return () => {
      marker.remove()
    }
  }, [map, searchResult])

  // Layer visibility (basemap and labels). Analysis result layers are
  // shown from the results panel instead (lib/analysisMap.ts).
  useEffect(() => {
    if (!map || !ready) return
    const vis = (on: boolean) => (on ? 'visible' : 'none')
    map.setLayoutProperty('satellite', 'visibility', vis(view === 'satellite'))
    map.setLayoutProperty('osm', 'visibility', vis(view === 'map'))
    // OSM tiles already include labels, so the Esri label overlays only show on satellite.
    const labels = vis(view === 'satellite')
    map.setLayoutProperty('labels-streets', 'visibility', labels)
    map.setLayoutProperty('labels-places', 'visibility', labels)
  }, [map, ready, view])

  // The map stays full width under the left column; the column's width is the map's left
  // padding, eased with the column's slide (no canvas resize, so nothing jumps). Declared after
  // the tab-switch jump above so a restored view keeps its centre. Tab switches and the first
  // paint apply it instantly.
  const insetTab = useRef<string | null>(null)
  useEffect(() => {
    if (!map) return
    const tabChanged = insetTab.current !== activeTabId
    insetTab.current = activeTabId
    setLeftInset(map, leftInset, tabChanged || prefersReducedMotion() ? 'instant' : 'animate')
  }, [map, leftInset, activeTabId])

  // maplibre-gl.css forces `position: relative` on the map container (and, being
  // unlayered, beats Tailwind utilities), so positioning lives on a wrapper.
  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="h-full w-full" />
      {map && ready && <AnalysingOverlay map={map} />}
    </div>
  )
}
