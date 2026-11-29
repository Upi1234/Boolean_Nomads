import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { leftInsetOf, useApp } from '../store'
import { mapHandle, prefersReducedMotion, setLeftInset } from '../lib/mapHandle'
import {
  SLOPE_COLORS,
  plot,
  plotAreaLabel,
  plotLabelAnchor,
  slopeZones,
  bestZone,
  bestZoneLabelAnchor,
} from '../data/plot'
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

/** Demo-plot overlays, hidden while the analysis flow runs. */
const DEMO_LAYERS = ['plot-line'] as const
/** Placeholder geometry with invented values (data/plot.ts): never shown, real layers come from
 *  each report's results (lib/analysisMap.ts). */
const PLACEHOLDER_LAYERS = ['slope-fill', 'best-zone-line'] as const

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

function labelEl(text: string, className: string) {
  const el = document.createElement('div')
  el.className = `pointer-events-none whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px]/4 font-semibold shadow-sm ${className}`
  el.textContent = text
  return el
}

/** Returns the demo plot's HTML labels, so the analysis flow can hide them. */
function addOverlays(map: maplibregl.Map): { plotLabel: maplibregl.Marker; zoneLabel: maplibregl.Marker } {
  map.addSource('slope', { type: 'geojson', data: slopeZones })
  map.addSource('best-zone', { type: 'geojson', data: bestZone })
  map.addSource('plot', { type: 'geojson', data: plot })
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

  map.addLayer({
    id: 'slope-fill',
    type: 'fill',
    source: 'slope',
    paint: {
      'fill-color': [
        'match',
        ['get', 'cls'],
        'flat', SLOPE_COLORS.flat,
        'gentle', SLOPE_COLORS.gentle,
        'steep', SLOPE_COLORS.steep,
        'very-steep', SLOPE_COLORS['very-steep'],
        '#999999',
      ],
      'fill-opacity': 0.7,
    },
  })
  map.addLayer({
    id: 'best-zone-line',
    type: 'line',
    source: 'best-zone',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#FFFFFF', 'line-width': 2, 'line-dasharray': [2, 2] },
  })
  map.addLayer({
    id: 'plot-line',
    type: 'line',
    source: 'plot',
    layout: { 'line-join': 'round' },
    paint: { 'line-color': '#2F6BFF', 'line-width': 2.5 },
  })

  // HTML labels (no glyph server / API key needed).
  const plotLabel = new maplibregl.Marker({ element: labelEl(plotAreaLabel, 'bg-[#2F6BFF] text-white'), anchor: 'bottom', offset: [0, -6] })
    .setLngLat(plotLabelAnchor)
    .addTo(map)
  const zoneLabel = new maplibregl.Marker({ element: labelEl('Flattest area', 'bg-white/90 text-[#1F2328]'), anchor: 'center' })
    .setLngLat(bestZoneLabelAnchor)
    .addTo(map)
  return { plotLabel, zoneLabel }
}

/* ---------- MapView ---------- */

export function MapView() {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const [map, setMap] = useState<maplibregl.Map | null>(null)
  const [ready, setReady] = useState(false)
  const plotLabelRef = useRef<maplibregl.Marker | null>(null)
  const zoneLabelRef = useRef<maplibregl.Marker | null>(null)

  const view = useApp((s) => s.view)
  const leftInset = useApp(leftInsetOf)
  const coverage = useApp((s) => s.coverage)
  const searchSources = useApp((s) => s.searchSources)
  const restoreView = useApp((s) => s.restoreView)
  const activeTabId = useApp((s) => s.activeTabId)
  // While the analysis flow runs, the demo plot's overlays give way to the drawn plot.
  const analysing = useApp((s) => s.analysis.stage !== null && s.analysis.stage !== 'start')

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

    m.on('zoom', () => useApp.getState().setMapZoom(m.getZoom()))
    m.on('moveend', () => useApp.getState().setMapCenter(m.getCenter().toArray()))

    m.on('load', () => {
      const labels = addOverlays(m)
      plotLabelRef.current = labels.plotLabel
      zoneLabelRef.current = labels.zoneLabel
      setReady(true)
    })

    return () => {
      m.remove()
      mapRef.current = null
      mapHandle.current = null
      plotLabelRef.current = null
      zoneLabelRef.current = null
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

  // Layer visibility (basemap, labels, demo overlays). Analysis result layers are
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
    // Demo overlays exist only inside Catalonia; elsewhere they stay hidden.
    for (const id of DEMO_LAYERS) map.setLayoutProperty(id, 'visibility', vis(!analysing && coverage === 'full'))
    for (const id of PLACEHOLDER_LAYERS) map.setLayoutProperty(id, 'visibility', 'none')
    plotLabelRef.current?.getElement().classList.toggle('hidden', analysing)
    zoneLabelRef.current?.getElement().classList.add('hidden')
  }, [map, ready, view, coverage, analysing])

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
