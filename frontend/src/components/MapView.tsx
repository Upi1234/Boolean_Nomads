import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { useApp } from '../store'
import {
  START_CENTER,
  SLOPE_COLORS,
  plot,
  plotAreaLabel,
  plotLabelAnchor,
  slopeZones,
  bestZone,
  bestZoneLabelAnchor,
  protectedOverlap,
  floodZone,
} from '../data/plot'
import { CATALONIA, MAP_MAX_BOUNDS, MAP_MIN_ZOOM } from '../lib/regions'
import { SOURCE_ATTRIBUTION, type SearchSource } from '../lib/geocode'

// MapLibre v6 looks for its worker next to its own module URL, which Vite's bundle
// doesn't provide — without this, GeoJSON layers (plot, slope, zones) never render.
maplibregl.setWorkerUrl(workerUrl)

const TERRAIN = { source: 'dem', exaggeration: 1 } as const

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
    dem: {
      type: 'raster-dem',
      tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
      encoding: 'terrarium',
      tileSize: 256,
      maxzoom: 15,
      attribution: 'Terrain © Mapzen, AWS Terrain Tiles',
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

/** Map layer ids controlled by each store toggle. */
const TOGGLED_LAYERS = {
  slope: ['slope-fill'],
  flood: ['flood-fill', 'flood-line'],
  constraints: ['protected-fill', 'protected-line'],
} as const

const EASE_MS = 800
const FLY_MS = 1600
/** The Catalonia outline shows only when zoomed out, to show where analysis is available. */
const BOUNDARY_MAX_ZOOM = 9

function attributionControl(sources: SearchSource[]) {
  return new maplibregl.AttributionControl({
    compact: false,
    customAttribution: sources.map((s) => SOURCE_ATTRIBUTION[s]),
  })
}

function setRotation(map: maplibregl.Map, enabled: boolean) {
  if (enabled) {
    map.dragRotate.enable()
    map.touchZoomRotate.enableRotation()
    map.touchPitch.enable()
    map.keyboard.enableRotation()
  } else {
    map.dragRotate.disable()
    map.touchZoomRotate.disableRotation()
    map.touchPitch.disable()
    map.keyboard.disableRotation()
  }
}

/** Terrain is on only in 3D and while the "3D terrain" layer toggle is on. */
function syncTerrain(map: maplibregl.Map) {
  const { viewMode, layers } = useApp.getState()
  map.setTerrain(viewMode === '3d' && layers.terrain ? TERRAIN : null)
}

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))

/** 8×8 diagonal red hatch for the protected-area fill. */
function hatchImage() {
  const size = 8
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      const onStripe = (x + y) % size < 2
      data.set(onStripe ? [214, 69, 69, 220] : [214, 69, 69, 40], i)
    }
  }
  return { width: size, height: size, data }
}

function labelEl(text: string, className: string) {
  const el = document.createElement('div')
  el.className = `pointer-events-none whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px]/4 font-semibold shadow-sm ${className}`
  el.textContent = text
  return el
}

function addOverlays(map: maplibregl.Map) {
  map.addImage('hatch', hatchImage(), { pixelRatio: 2 })

  map.addSource('slope', { type: 'geojson', data: slopeZones })
  map.addSource('flood', { type: 'geojson', data: floodZone })
  map.addSource('protected', { type: 'geojson', data: protectedOverlap })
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
    id: 'flood-fill',
    type: 'fill',
    source: 'flood',
    layout: { visibility: 'none' },
    paint: { 'fill-color': '#3B82F6', 'fill-opacity': 0.45 },
  })
  map.addLayer({
    id: 'flood-line',
    type: 'line',
    source: 'flood',
    layout: { visibility: 'none' },
    paint: { 'line-color': '#2563EB', 'line-width': 1.5 },
  })
  map.addLayer({
    id: 'protected-fill',
    type: 'fill',
    source: 'protected',
    layout: { visibility: 'none' },
    paint: { 'fill-pattern': 'hatch' },
  })
  map.addLayer({
    id: 'protected-line',
    type: 'line',
    source: 'protected',
    layout: { visibility: 'none' },
    paint: { 'line-color': '#D64545', 'line-width': 1.5 },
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

  // HTML labels (no glyph server / API key needed); markers follow the terrain.
  new maplibregl.Marker({ element: labelEl(plotAreaLabel, 'bg-[#2F6BFF] text-white'), anchor: 'bottom', offset: [0, -6] })
    .setLngLat(plotLabelAnchor)
    .addTo(map)
  new maplibregl.Marker({ element: labelEl('Flattest area', 'bg-white/90 text-[#1F2328]'), anchor: 'center' })
    .setLngLat(bestZoneLabelAnchor)
    .addTo(map)
}

/* ---------- Map controls (zoom, 2D/3D, compass) ---------- */

const ctrlBtn =
  'flex items-center justify-center size-8 cursor-pointer text-[#1F2328] hover:bg-[#F2F3F5]'
const ctrlShadow = 'shadow-[0px_2px_8px_#1F232829]'

function MapControls({ map, bearing }: { map: maplibregl.Map | null; bearing: number }) {
  const viewMode = useApp((s) => s.viewMode)
  const toggleViewMode = useApp((s) => s.toggleViewMode)
  const is3d = viewMode === '3d'

  return (
    <div className="absolute z-10 top-3 right-3 flex flex-col gap-2">
      <div className={`flex flex-col rounded-lg overflow-hidden bg-white divide-y divide-[#E3E5E8] ${ctrlShadow}`}>
        <button type="button" aria-label="Zoom in" className={ctrlBtn} onClick={() => map?.zoomIn()}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M7 2v10M2 7h10" />
          </svg>
        </button>
        <button type="button" aria-label="Zoom out" className={ctrlBtn} onClick={() => map?.zoomOut()}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M2 7h10" />
          </svg>
        </button>
      </div>

      {/* Two-state view toggle: shows the current mode; dark = 3D active. */}
      <button
        type="button"
        aria-pressed={is3d}
        aria-label={is3d ? 'Switch to 2D view' : 'Switch to 3D view'}
        title="Toggle 2D / 3D (3)"
        onClick={toggleViewMode}
        className={`size-8 rounded-lg text-xs/4 font-semibold cursor-pointer ${ctrlShadow} ${
          is3d ? 'bg-[#1F2328] text-white' : 'bg-white text-[#1F2328] hover:bg-[#F2F3F5]'
        }`}
      >
        {is3d ? '3D' : '2D'}
      </button>

      {is3d && (
        <button
          type="button"
          aria-label="Reset bearing to north"
          title="Reset north"
          onClick={() => map?.easeTo({ bearing: 0, duration: 400 })}
          className={`${ctrlBtn} rounded-lg bg-white ${ctrlShadow}`}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" style={{ transform: `rotate(${-bearing}deg)` }}>
            <path d="M8 1.5l3 6.5H5z" fill="#D64545" />
            <path d="M8 14.5L5 8h6z" fill="#9CA3AF" />
          </svg>
        </button>
      )}
    </div>
  )
}

/* ---------- MapView ---------- */

export function MapView() {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const [map, setMap] = useState<maplibregl.Map | null>(null)
  const [ready, setReady] = useState(false)
  const [bearing, setBearing] = useState(0)

  const layers = useApp((s) => s.layers)
  const basemap = useApp((s) => s.basemap)
  const viewMode = useApp((s) => s.viewMode)
  const slopeOpacity = useApp((s) => s.slopeOpacity)
  const toggleViewMode = useApp((s) => s.toggleViewMode)
  const coverage = useApp((s) => s.coverage)
  const searchPlace = useApp((s) => s.searchPlace)
  const searchSources = useApp((s) => s.searchSources)

  // Create the map once. StrictMode runs mount → cleanup → mount in dev; the ref
  // guard plus remove() in cleanup ensure only one live map at a time.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    // Starts flat and top-down (2D): no tilt, no rotation, no terrain.
    // Opens on the demo plot. Without a plot it would open on SPAIN_VIEW (regions.ts).
    // Panning is limited to Spain (+1°), since search covers only Spain.
    const m = new maplibregl.Map({
      container: containerRef.current,
      style,
      center: START_CENTER,
      zoom: 17.5,
      minZoom: MAP_MIN_ZOOM,
      maxBounds: MAP_MAX_BOUNDS,
      pitch: 0,
      bearing: 0,
      maxPitch: 0,
      // Added below, so search attributions can be swapped in later.
      attributionControl: false,
    })
    mapRef.current = m
    setMap(m)
    setRotation(m, false)

    m.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left')
    m.on('rotate', () => setBearing(m.getBearing()))
    m.on('moveend', () => useApp.getState().setMapCenter(m.getCenter().toArray()))

    m.on('load', () => {
      m.setSky({
        'sky-color': '#9CC8F2',
        'horizon-color': '#E6EEF6',
        'fog-color': '#E6EEF6',
        'sky-horizon-blend': 0.6,
        'horizon-fog-blend': 0.6,
        'fog-ground-blend': 0.4,
        'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 12, 0],
      })
      addOverlays(m)
      setReady(true)
    })

    return () => {
      m.remove()
      mapRef.current = null
      setMap(null)
      setReady(false)
    }
  }, [])

  // Attribution: map sources plus the geocoders that have been used.
  useEffect(() => {
    if (!map) return
    const ctrl = attributionControl(searchSources)
    map.addControl(ctrl, 'bottom-right')
    return () => {
      map.removeControl(ctrl)
    }
  }, [map, searchSources])

  // Fly to the picked search result and mark it.
  const markerRef = useRef<maplibregl.Marker | null>(null)
  useEffect(() => {
    if (!map || !searchPlace) return
    const { lng, lat, bbox, zoom } = searchPlace
    markerRef.current ??= new maplibregl.Marker({ color: '#1F2328' })
    markerRef.current.setLngLat([lng, lat]).addTo(map)
    if (bbox && (bbox[2] - bbox[0] > 1e-5 || bbox[3] - bbox[1] > 1e-5)) {
      map.fitBounds(bbox, { maxZoom: zoom, padding: 80, duration: FLY_MS })
    } else {
      map.flyTo({ center: [lng, lat], zoom, duration: FLY_MS })
    }
  }, [map, searchPlace])
  useEffect(
    () => () => {
      markerRef.current?.remove()
    },
    [],
  )

  // Layer visibility (basemap, labels, overlays) + terrain, synced from the store.
  useEffect(() => {
    if (!map || !ready) return
    const vis = (on: boolean) => (on ? 'visible' : 'none')
    map.setLayoutProperty('satellite', 'visibility', vis(basemap === 'satellite' && layers.satellite))
    map.setLayoutProperty('osm', 'visibility', vis(basemap === 'map'))
    // OSM tiles already include labels, so the Esri label overlays only show on satellite.
    const labels = vis(basemap === 'satellite' && layers.labels)
    map.setLayoutProperty('labels-streets', 'visibility', labels)
    map.setLayoutProperty('labels-places', 'visibility', labels)
    // Analysis overlays exist only inside Catalonia; elsewhere they stay hidden.
    for (const [key, ids] of Object.entries(TOGGLED_LAYERS)) {
      const visibility = vis(coverage === 'full' && layers[key as keyof typeof TOGGLED_LAYERS])
      for (const id of ids) map.setLayoutProperty(id, 'visibility', visibility)
    }
    // In 2D terrain stays off; the 2D transition removes it once its ease ends.
    if (useApp.getState().viewMode === '3d') syncTerrain(map)
  }, [map, ready, layers, basemap, coverage])

  // 2D ⇄ 3D transitions. Skipped on the first run: the map already starts in 2D.
  const prevMode = useRef(viewMode)
  useEffect(() => {
    if (!map || !ready || prevMode.current === viewMode) return
    prevMode.current = viewMode

    if (viewMode === '3d') {
      map.setMaxPitch(85)
      syncTerrain(map)
      setRotation(map, true)
      map.easeTo({ pitch: 60, duration: EASE_MS })
      return
    }

    map.easeTo({ pitch: 0, bearing: 0, duration: EASE_MS })
    map.once('moveend', () => {
      // The user may have switched back to 3D before the ease finished.
      if (useApp.getState().viewMode !== '2d') return
      map.setTerrain(null)
      setRotation(map, false)
      map.setMaxPitch(0)
    })
  }, [map, ready, viewMode])

  // "3" toggles 2D / 3D (ignored while typing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '3' || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return
      toggleViewMode()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggleViewMode])

  // Slope overlay opacity (store value is 0–100).
  useEffect(() => {
    if (!map || !ready) return
    map.setPaintProperty('slope-fill', 'fill-opacity', slopeOpacity / 100)
  }, [map, ready, slopeOpacity])

  // maplibre-gl.css forces `position: relative` on the map container (and, being
  // unlayered, beats Tailwind utilities), so positioning lives on a wrapper.
  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="h-full w-full" />
      <MapControls map={map} bearing={bearing} />
    </div>
  )
}
