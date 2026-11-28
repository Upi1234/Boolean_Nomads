import { useEffect, useId, useState, type CSSProperties } from 'react'
import type { Map } from 'maplibre-gl'
import { useApp } from '../../store'
import { charById } from '../../data/analysis'

/**
 * Board 3 · "Analysing effect": an SVG drawn from the plot polygon in screen space
 * (map.project), redrawn on every map move. Geometry offsets are the board's,
 * measured from the plot's bounding box (730–1070 × 290–660 on the board).
 */
export function AnalysingOverlay({ map }: { map: Map }) {
  const stage = useApp((s) => s.analysis.stage)
  const vertices = useApp((s) => s.analysis.vertices)
  const queue = useApp((s) => s.analysis.queue)
  const resolved = useApp((s) => s.analysis.resolved)
  const [, setFrame] = useState(0)
  const uid = useId().replace(/:/g, '')
  const active = stage === 'generating' && vertices.length >= 3

  useEffect(() => {
    if (!active) return
    let raf = 0
    const redraw = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => setFrame((n) => n + 1))
    }
    map.on('move', redraw)
    map.on('resize', redraw)
    return () => {
      cancelAnimationFrame(raf)
      map.off('move', redraw)
      map.off('resize', redraw)
    }
  }, [map, active])

  if (!active) return null

  const pts = vertices.map((v) => map.project(v))
  const d = `M${pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L')} Z`
  const xs = pts.map((p) => p.x)
  const ys = pts.map((p) => p.y)
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const w = x1 - x0
  const h = y1 - y0

  // Faint guide lines every 60px from 10px below the top; corner brackets 18 × 6 px outside the box.
  const guides: number[] = []
  for (let y = y0 + 10; y < y1; y += 60) guides.push(y)
  const bx0 = x0 - 18
  const bx1 = x1 + 22
  const by0 = y0 - 6
  const by1 = y1 + 6
  const arm = 16
  const brackets = `M${bx0} ${by0 + arm}v-${arm}h${arm}M${bx1 - arm} ${by0}h${arm}v${arm}M${bx1} ${by1 - arm}v${arm}h-${arm}M${bx0 + arm} ${by1}h-${arm}v-${arm}`

  const current = queue[Math.min(resolved, queue.length - 1)]
  const label = current ? `Analysing ${charById(current).title.toLowerCase()} · ${Math.min(resolved + 1, queue.length)} of ${queue.length}` : ''

  const clip = `${uid}-clip`
  const sweep = `${uid}-sweep`
  const tint = `${uid}-tint`

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <svg className="absolute inset-0 size-full">
        <defs>
          <clipPath id={clip}>
            <path d={d} />
          </clipPath>
          <linearGradient id={sweep} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="0.42" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.85" />
            <stop offset="0.58" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={tint} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#9FB8FF" stopOpacity="0.28" />
            <stop offset="1" stopColor="#C9F0D8" stopOpacity="0.28" />
          </linearGradient>
        </defs>
        {/* Soft white halo */}
        <path d={d} fill="none" stroke="#FFFFFF59" strokeWidth="14" strokeLinejoin="round" />
        <path d={d} fill="none" stroke="#FFFFFF8C" strokeWidth="7" strokeLinejoin="round" />
        <g clipPath={`url(#${clip})`}>
          <rect x={x0 - 30} y={y0 - 30} width={w + 60} height={h + 60} fill={`url(#${tint})`} />
          <rect className="sv-sweep" x={x0 - 90} y={y0 - 90} width={w + 180} height={h + 190} fill={`url(#${sweep})`} />
          {guides.map((y) => (
            <path key={y} d={`M${x0 - 30} ${y}H${x1 + 30}`} fill="none" stroke="#FFFFFF26" />
          ))}
          <g className="sv-scan" style={{ '--scan-h': `${h}px` } as CSSProperties}>
            <path d={`M${x0 - 30} ${y0}H${x1 + 30}`} fill="none" stroke="#FFFFFF" strokeWidth="2" />
            <path d={`M${x0 - 30} ${y0}H${x1 + 30}`} fill="none" stroke="#FFFFFF66" strokeWidth="10" />
          </g>
        </g>
        <path d={d} fill="none" stroke="#1A1A1A" strokeWidth="2" strokeLinejoin="round" />
        <path d={brackets} fill="none" stroke="#1A1A1A" strokeWidth="2" strokeLinecap="round" />
      </svg>

      {/* "Analysing … · 3 of 7" pill, 22px above the brackets, centred on the plot. */}
      {label && (
        <div
          className="[font-synthesis:none] absolute flex items-center py-1.5 px-2.5 rounded-full gap-2 bg-ui-fg antialiased whitespace-nowrap -translate-x-1/2 -translate-y-full"
          style={{ left: (bx0 + bx1) / 2, top: by0 - 22 }}
        >
          <span className="rounded-full shrink-0 bg-[#7CE0A3] size-1.75" />
          <span className="font-medium text-white text-[11px]/3.5">{label}</span>
        </div>
      )}
    </div>
  )
}
