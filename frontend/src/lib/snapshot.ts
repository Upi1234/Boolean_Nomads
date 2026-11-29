import { bbox } from '@turf/turf'
import { plotPolygon, type LngLat } from '../data/analysis'
import type * as maplibregl from 'maplibre-gl'
import { mapHandle } from './mapHandle'

const OUT_W = 640
const OUT_H = 360
const IDLE_TIMEOUT_MS = 4000
/** Result layers (lib/analysisMap.ts): hidden while capturing, so the cover shows the plain plot. */
const RESULT_LAYERS = ['an-result-fill', 'an-result-line', 'an-result-dash', 'an-result-pt']

function waitFor(map: maplibregl.Map, event: 'idle' | 'moveend') {
  return new Promise<void>((resolve) => {
    const t = setTimeout(resolve, IDLE_TIMEOUT_MS)
    map.once(event, () => {
      clearTimeout(t)
      resolve()
    })
  })
}

/**
 * Fits the map to the plot, waits for the tiles, then crops the canvas around the plot into a
 * small JPEG (data URL) for the report cover. Needs the map's preserveDrawingBuffer (MapView).
 * Returns null when the map is missing or the canvas cannot be read (e.g. tiles without CORS).
 */
export async function capturePlotSnapshot(vertices: LngLat[]): Promise<string | null> {
  const map = mapHandle.current
  const poly = plotPolygon(vertices)
  if (!map || !poly) return null
  const [w, s, e, n] = bbox(poly)
  // Let the results view finish framing the plot, and keep the user's view: only a plot that is
  // not fully on screen is fitted first.
  if (map.isMoving()) await waitFor(map, 'moveend')
  const { clientWidth: vw, clientHeight: vh } = map.getContainer()
  const onScreen = [map.project([w, n]), map.project([e, s])].every((p) => p.x >= 0 && p.y >= 0 && p.x <= vw && p.y <= vh)
  if (!onScreen) map.fitBounds([w, s, e, n], { padding: 120, maxZoom: 19, duration: 0 })
  // The cover shows the plain plot: the result layers (e.g. "every result" after a run) are
  // hidden for the capture and put back right after.
  const hidden = RESULT_LAYERS.filter((id) => map.getLayer(id) && map.getLayoutProperty(id, 'visibility') !== 'none')
  for (const id of hidden) map.setLayoutProperty(id, 'visibility', 'none')
  const idle = waitFor(map, 'idle')
  map.triggerRepaint()
  await idle

  try {
    const src = map.getCanvas()
    const ratio = src.width / src.clientWidth || 1
    // Plot box on screen, grown to the output's aspect ratio with some margin.
    const a = map.project([w, n])
    const b = map.project([e, s])
    const cx = (a.x + b.x) / 2
    const cy = (a.y + b.y) / 2
    let bw = Math.abs(b.x - a.x) * 1.4 + 40
    let bh = Math.abs(b.y - a.y) * 1.4 + 40
    if (bw / bh > OUT_W / OUT_H) bh = (bw * OUT_H) / OUT_W
    else bw = (bh * OUT_W) / OUT_H
    // Keep the crop inside the canvas (the whole canvas is drawn, even under the left column).
    const cw = src.clientWidth
    const ch = src.clientHeight
    const fit = Math.min(1, cw / bw, ch / bh)
    bw *= fit
    bh *= fit
    const out = document.createElement('canvas')
    out.width = OUT_W
    out.height = OUT_H
    const ctx = out.getContext('2d')
    if (!ctx) return null
    ctx.fillStyle = '#E5E7EB'
    ctx.fillRect(0, 0, OUT_W, OUT_H)
    const x0 = Math.min(Math.max(cx - bw / 2, 0), cw - bw)
    const y0 = Math.min(Math.max(cy - bh / 2, 0), ch - bh)
    ctx.drawImage(src, x0 * ratio, y0 * ratio, bw * ratio, bh * ratio, 0, 0, OUT_W, OUT_H)

    // Plot outline drawn here rather than relying on the map's own (thin, dark) line, so it
    // reads on any basemap: white line on a dark halo, light fill.
    const pts = vertices.map((v) => {
      const p = map.project(v)
      return [((p.x - x0) * OUT_W) / bw, ((p.y - y0) * OUT_H) / bh] as const
    })
    ctx.beginPath()
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
    ctx.closePath()
    ctx.lineJoin = 'round'
    ctx.fillStyle = 'rgba(255,255,255,0.14)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'
    ctx.lineWidth = 5
    ctx.stroke()
    ctx.strokeStyle = '#FFFFFF'
    ctx.lineWidth = 2.5
    ctx.stroke()
    return out.toDataURL('image/jpeg', 0.8)
  } catch {
    return null
  } finally {
    for (const id of hidden) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'visible')
  }
}
