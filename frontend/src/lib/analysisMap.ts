import { useEffect } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { GeoJSONSource } from 'maplibre-gl'
import type { Feature, Geometry } from 'geojson'

type PaddingOptions = { top: number; bottom: number; left: number; right: number }
import { bbox, featureCollection, lineString } from '@turf/turf'
import { DASHBOARD, leftInsetOf, useApp, type Analysis } from '../store'
import { setLeftInset } from './mapHandle'
import { formatDrawnArea, formatLength, plotPolygon, plotStats, type CharacteristicId, type LngLat, type ResultLayer } from '../data/analysis'

/** The backend's map layer for a result of the current report (null: none to show). */
function resultLayer(reportId: string | null, id: CharacteristicId): ResultLayer | null {
  if (!reportId) return null
  return useApp.getState().reports.find((r) => r.id === reportId)?.results?.[id]?.layer ?? null
}

/* MapLibre side of the analysis flow: drawing, plot outline, result layers, camera. */

const EMPTY = featureCollection([])
const AMBER = '#E8A900'
const INK = '#1A1A1A'
/** Clicks this close (px) to the first corner close the ring. */
const CLOSE_PX = 12
const FIT_MS = 900

/** Panel sizes from the Paper boards (all panels sit 12px from the edges). The left column is
 *  not counted here: it is the map's own left padding (setLeftInset), which fits add to. */
const CONFIGURE_W = 480
const DETAIL_W = 340
const EDGE = 12
const GAP = 80

const SOURCES = ['an-result', 'an-plot', 'an-rubber', 'an-vertices'] as const
const LAYERS = ['an-result-fill', 'an-result-line', 'an-result-dash', 'an-result-pt', 'an-plot-fill', 'an-plot-line', 'an-rubber', 'an-vertices']

function addLayers(map: maplibregl.Map) {
  for (const id of SOURCES) map.addSource(id, { type: 'geojson', data: EMPTY })

  // Result layer (per characteristic): styles come from feature properties (data/analysis.ts).
  map.addLayer({
    id: 'an-result-fill',
    type: 'fill',
    source: 'an-result',
    filter: ['==', ['geometry-type'], 'Polygon'],
    paint: { 'fill-color': ['coalesce', ['get', 'fill'], '#999999'], 'fill-opacity': ['coalesce', ['get', 'fillOpacity'], 0.3] },
  })
  const lineFilter = (dashed: boolean): maplibregl.FilterSpecification => [
    'all',
    ['has', 'stroke'],
    ['==', ['coalesce', ['get', 'dashed'], false], dashed],
  ]
  const linePaint: maplibregl.LineLayerSpecification['paint'] = {
    'line-color': ['get', 'stroke'],
    'line-width': ['coalesce', ['get', 'width'], 2],
    'line-opacity': ['coalesce', ['get', 'opacity'], 1],
  }
  map.addLayer({ id: 'an-result-line', type: 'line', source: 'an-result', filter: lineFilter(false), layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: linePaint })
  map.addLayer({ id: 'an-result-dash', type: 'line', source: 'an-result', filter: lineFilter(true), paint: { ...linePaint, 'line-dasharray': [2.7, 2.7] } })
  // Poles: r 4, white, amber stroke 2. Dot: solid ink r 4 (board 4).
  map.addLayer({
    id: 'an-result-pt',
    type: 'circle',
    source: 'an-result',
    filter: ['==', ['geometry-type'], 'Point'],
    paint: {
      'circle-radius': ['match', ['get', 'pt'], 'pole', 3, 4],
      'circle-color': ['match', ['get', 'pt'], 'pole', '#FFFFFF', INK],
      'circle-stroke-color': AMBER,
      'circle-stroke-width': ['match', ['get', 'pt'], 'pole', 2, 0],
    },
  })

  // Plot: amber while drawing, ink afterwards (paint set per stage below).
  map.addLayer({ id: 'an-plot-fill', type: 'fill', source: 'an-plot', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': 'rgba(245,183,0,0.12)' } })
  map.addLayer({ id: 'an-plot-line', type: 'line', source: 'an-plot', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': AMBER, 'line-width': 2.5 } })
  map.addLayer({ id: 'an-rubber', type: 'line', source: 'an-rubber', paint: { 'line-color': AMBER, 'line-width': 1.5, 'line-dasharray': [2, 2] } })
  // SVG r 5 + 2.5 stroke (centred) = white core r 3.75 + 2.5 ring outside it.
  map.addLayer({
    id: 'an-vertices',
    type: 'circle',
    source: 'an-vertices',
    paint: { 'circle-radius': 3.75, 'circle-color': '#FFFFFF', 'circle-stroke-color': AMBER, 'circle-stroke-width': 2.5 },
  })
}

const src = (map: maplibregl.Map, id: (typeof SOURCES)[number]) => map.getSource(id) as GeoJSONSource

/* ---------- HTML labels (board styles) ---------- */

function el(html: string) {
  const d = document.createElement('div')
  d.className = 'pointer-events-none [font-synthesis:none] antialiased'
  d.innerHTML = html
  return d
}

const esc = (t: string) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)

function areaLabelHtml(areaText: string, perimeterText: string) {
  return `<div class="flex flex-col items-center py-1.5 px-2.5 rounded-lg gap-0.5 bg-[#1A1A1A] whitespace-nowrap">
    <div class="font-semibold text-white text-[13px]/4">${esc(areaText)}</div>
    <div class="text-[#FFFFFFA6] text-[10px]/3">Perimeter ${esc(perimeterText)}</div>
  </div>`
}

function resultLabel(kind: 'distance' | 'substation' | 'tag', text: string) {
  if (kind === 'distance')
    return { html: `<div class="py-0.75 px-1.75 rounded-md bg-[#1A1A1A] whitespace-nowrap font-semibold text-white text-[11px]/3.5">${esc(text)}</div>`, anchor: 'right' as const, offset: [-26, -2] as [number, number] }
  if (kind === 'substation')
    return {
      html: `<div class="flex items-center gap-1.5">
        <div class="flex items-center justify-center rounded-md shrink-0 [box-shadow:#00000040_0px_1px_4px] bg-[#E8A900] border-2 border-white size-6.5">
          <svg width="14" height="14" viewBox="0 0 24 24"><path d="M13 2L5 13h6l-1 9 8-11h-6z" fill="#FFFFFF"/></svg>
        </div>
        <div class="py-0.5 px-1.5 rounded-sm bg-[#FFFFFFE6] whitespace-nowrap font-semibold text-black text-[11px]/3.5">${esc(text)}</div>
      </div>`,
      anchor: 'left' as const,
      offset: [-13, 0] as [number, number],
    }
  return { html: `<div class="py-0.5 px-1.5 rounded-sm bg-[#FFFFFFE6] whitespace-nowrap font-semibold text-black text-[11px]/3.5">${esc(text)}</div>`, anchor: 'left' as const, offset: [6, 0] as [number, number] }
}

/* ---------- Camera ---------- */

function stagePadding(a: Analysis): PaddingOptions | null {
  switch (a.stage) {
    case 'configure':
      return { top: 120, bottom: 140, left: GAP, right: CONFIGURE_W + 24 }
    case 'generating':
      return { top: 180, bottom: 180, left: GAP, right: GAP }
    case 'results':
      return { top: 180, bottom: 220, left: GAP, right: a.selectedResultId ? EDGE + DETAIL_W + GAP : GAP }
    default:
      return null
  }
}

/** Shrinks padding that wouldn't leave room for the plot (small windows). */
function fitPadding(map: maplibregl.Map, p: PaddingOptions): PaddingOptions {
  const { clientWidth, clientHeight: h } = map.getContainer()
  const w = clientWidth - (map.getPadding().left ?? 0)
  const kx = Math.min(1, (w - 160) / (p.left + p.right))
  const ky = Math.min(1, (h - 160) / (p.top + p.bottom))
  return { left: p.left * kx, right: p.right * kx, top: p.top * ky, bottom: p.bottom * ky }
}

/* ---------- Hook ---------- */

/** Wires the analysis flow into the map. Call once MapView's style has loaded. */
export function useAnalysisMap(map: maplibregl.Map | null, ready: boolean) {
  useEffect(() => {
    if (!map || !ready) return
    // Idempotent: a previous run's teardown may not have removed them (e.g. style not ready).
    if (!map.getSource('an-plot')) addLayers(map)

    let areaMarker: maplibregl.Marker | null = null
    let labels: maplibregl.Marker[] = []
    let lastFitKey = ''
    let cursor: LngLat | null = null

    const clearLabels = () => {
      labels.forEach((m) => m.remove())
      labels = []
    }

    const drawRubber = () => {
      const a = useApp.getState().analysis
      const last = a.vertices[a.vertices.length - 1]
      const on = a.stage === 'drawing' && !a.closed && last && cursor
      src(map, 'an-rubber').setData(on ? featureCollection([lineString([last, cursor!])]) : EMPTY)
    }

    /** `restored`: the analysis was swapped in by a tab switch, so keep the restored camera. */
    const sync = (a: Analysis, prev?: Analysis, restored = false) => {
      const drawing = a.stage === 'drawing'
      const vis = (on: boolean) => (on ? 'visible' : 'none')

      // Plot: closed → the polygon. Open ring → fill the implied polygon but stroke only the drawn edges.
      const poly = plotPolygon(a.vertices)
      const open = drawing && !a.closed
      const plotFeatures: Feature<Geometry>[] = [...(poly ? [poly] : []), ...(open && a.vertices.length >= 2 ? [lineString(a.vertices)] : [])]
      src(map, 'an-plot').setData(featureCollection(plotFeatures))
      map.setFilter('an-plot-line', open ? ['==', ['geometry-type'], 'LineString'] : null)
      src(map, 'an-vertices').setData(drawing ? featureCollection(a.vertices.map((c) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'Point' as const, coordinates: c } }))) : EMPTY)
      drawRubber()

      // Board styles: 1 amber; 2 ink 2.5 + 6% fill; 3 drawn by the SVG overlay; 4 ink 2 + 5% fill.
      const showPlot = a.stage !== null && a.stage !== 'generating'
      map.setLayoutProperty('an-plot-fill', 'visibility', vis(showPlot))
      map.setLayoutProperty('an-plot-line', 'visibility', vis(showPlot))
      map.setPaintProperty('an-plot-fill', 'fill-color', drawing ? 'rgba(245,183,0,0.12)' : a.stage === 'configure' ? '#1A1A1A0F' : '#1A1A1A0D')
      map.setPaintProperty('an-plot-line', 'line-color', drawing ? AMBER : INK)
      map.setPaintProperty('an-plot-line', 'line-width', a.stage === 'results' ? 2 : 2.5)

      // Live area label at the plot's centre while drawing (board 1).
      const stats = drawing ? plotStats(a.vertices) : null
      if (stats) {
        const html = areaLabelHtml(formatDrawnArea(stats.area), formatLength(stats.perimeter))
        if (!areaMarker) areaMarker = new maplibregl.Marker({ element: el(html), anchor: 'center' }).setLngLat(stats.center).addTo(map)
        else {
          areaMarker.getElement().innerHTML = html
          areaMarker.setLngLat(stats.center)
        }
      } else {
        areaMarker?.remove()
        areaMarker = null
      }

      // Selected result's layer (board 4).
      const layerChanged = !prev || prev.selectedResultId !== a.selectedResultId || prev.layerVisible !== a.layerVisible || prev.vertices !== a.vertices || prev.stage !== a.stage
      if (layerChanged) {
        clearLabels()
        const layer = a.stage === 'results' && a.layerVisible && a.selectedResultId ? resultLayer(a.reportId, a.selectedResultId) : null
        src(map, 'an-result').setData(layer?.features ?? EMPTY)
        for (const l of layer?.labels ?? []) {
          const { html, anchor, offset } = resultLabel(l.kind, l.text)
          labels.push(new maplibregl.Marker({ element: el(html), anchor, offset }).setLngLat(l.at).addTo(map))
        }
      }

      // Drawing: crosshair, no double-click zoom (double-click closes the ring).
      map.getCanvas().style.cursor = drawing && !a.closed ? 'crosshair' : ''
      if (drawing) map.doubleClickZoom.disable()
      else map.doubleClickZoom.enable()

      // Frame the plot beside the open panels whenever the layout changes.
      const padding = stagePadding(a)
      const fitKey = `${a.stage}|${a.reportId}|${a.stage === 'results' ? !!a.selectedResultId : ''}`
      if (padding && poly && fitKey !== lastFitKey && !restored) {
        // The column may be opening in this same update (Generate report): take its padding
        // now, without moving the view, so this fit frames the plot beside it and the column's
        // own padding ease has nothing left to do.
        setLeftInset(map, leftInsetOf(useApp.getState()), 'still')
        map.fitBounds(bbox(poly) as [number, number, number, number], { padding: fitPadding(map, padding), maxZoom: 19, duration: FIT_MS })
      }
      lastFitKey = fitKey
    }

    const onClick = (e: maplibregl.MapMouseEvent) => {
      const { analysis: a, addVertex, closePlot } = useApp.getState()
      if (a.stage !== 'drawing' || a.closed) return
      const dist = (v: LngLat) => {
        const p = map.project(v)
        return Math.hypot(p.x - e.point.x, p.y - e.point.y)
      }
      if (a.vertices.length >= 3 && dist(a.vertices[0]) <= CLOSE_PX) return closePlot()
      // A click on the last corner (e.g. the 2nd click of a double-click) adds nothing.
      const last = a.vertices[a.vertices.length - 1]
      if (last && dist(last) <= 4) return
      addVertex([+e.lngLat.lng.toFixed(7), +e.lngLat.lat.toFixed(7)])
    }
    const onDblClick = (e: maplibregl.MapMouseEvent) => {
      const { analysis: a, closePlot } = useApp.getState()
      if (a.stage !== 'drawing' || a.closed) return
      e.preventDefault()
      closePlot()
    }
    const onMove = (e: maplibregl.MapMouseEvent) => {
      cursor = [e.lngLat.lng, e.lngLat.lat]
      if (useApp.getState().analysis.stage === 'drawing') drawRubber()
    }
    const onKey = (e: KeyboardEvent) => {
      const { analysis: a, undoVertex, activeTabId } = useApp.getState()
      const t = e.target as HTMLElement | null
      if (a.stage !== 'drawing' || activeTabId === DASHBOARD || (t && ['INPUT', 'TEXTAREA'].includes(t.tagName))) return
      if (e.key === 'Backspace' || (e.key === 'z' && (e.ctrlKey || e.metaKey))) {
        e.preventDefault()
        undoVertex()
      }
    }

    map.on('click', onClick)
    map.on('dblclick', onDblClick)
    map.on('mousemove', onMove)
    window.addEventListener('keydown', onKey)
    sync(useApp.getState().analysis, undefined, true)
    const unsub = useApp.subscribe((s, p) => {
      if (s.activeTabId !== p.activeTabId) sync(s.analysis, undefined, true)
      else if (s.analysis !== p.analysis) sync(s.analysis, p.analysis)
    })

    return () => {
      unsub()
      map.off('click', onClick)
      map.off('dblclick', onDblClick)
      map.off('mousemove', onMove)
      window.removeEventListener('keydown', onKey)
      areaMarker?.remove()
      clearLabels()
      try {
        for (const id of LAYERS) if (map.getLayer(id)) map.removeLayer(id)
        for (const id of SOURCES) if (map.getSource(id)) map.removeSource(id)
      } catch {
        /* map already removed */
      }
    }
  }, [map, ready])
}
