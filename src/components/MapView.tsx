import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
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
  },
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#E5E7EB' } },
    { id: 'satellite', type: 'raster', source: 'satellite' },
  ],
}

/** Map layer ids controlled by each store toggle. */
const TOGGLED_LAYERS = {
  satellite: ['satellite'],
  slope: ['slope-fill'],
  flood: ['flood-fill', 'flood-line'],
  constraints: ['protected-fill', 'protected-line'],
} as const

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

export function MapView() {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const [ready, setReady] = useState(false)

  const layers = useApp((s) => s.layers)
  const slopeOpacity = useApp((s) => s.slopeOpacity)

  // Create the map once. StrictMode runs mount → cleanup → mount in dev; the ref
  // guard plus remove() in cleanup ensure only one live map at a time.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return

    const map = new maplibregl.Map({
      container: containerRef.current,
      style,
      center: START_CENTER,
      zoom: 17.5,
      pitch: 55,
      bearing: 0,
      maxPitch: 85,
      attributionControl: { compact: true },
    })
    mapRef.current = map

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right')
    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left')

    map.on('load', () => {
      map.setSky({
        'sky-color': '#9CC8F2',
        'horizon-color': '#E6EEF6',
        'fog-color': '#E6EEF6',
        'sky-horizon-blend': 0.6,
        'horizon-fog-blend': 0.6,
        'fog-ground-blend': 0.4,
        'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 12, 0],
      })
      addOverlays(map)
      setReady(true)
    })

    return () => {
      map.remove()
      mapRef.current = null
      setReady(false)
    }
  }, [])

  // Sync layer visibility + terrain with the store (no map re-creation).
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    for (const [key, ids] of Object.entries(TOGGLED_LAYERS)) {
      const visibility = layers[key as keyof typeof TOGGLED_LAYERS] ? 'visible' : 'none'
      for (const id of ids) map.setLayoutProperty(id, 'visibility', visibility)
    }
    map.setTerrain(layers.terrain ? TERRAIN : null)
  }, [ready, layers])

  // Slope overlay opacity (store value is 0–100).
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    map.setPaintProperty('slope-fill', 'fill-opacity', slopeOpacity / 100)
  }, [ready, slopeOpacity])

  // maplibre-gl.css forces `position: relative` on the map container (and, being
  // unlayered, beats Tailwind utilities), so positioning lives on a wrapper.
  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="h-full w-full" />
    </div>
  )
}
