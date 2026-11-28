import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Map } from 'maplibre-gl'
import { useApp } from '../../store'
import { charById, type LngLat } from '../../data/analysis'

/* ---------- Timings (ms) ---------- */

const FADE_IN_MS = 400
const FADE_OUT_MS = 500
/** Sweep and scan line share this cycle (keyframes in index.css); the scan runs half a cycle behind. */
const CYCLE_MS = 2200
/** Each sparkle lives 900 ms of an 1800 ms cycle (sv-sparkle in index.css). */
const SPARKLE_CYCLE_MS = 1800
const SPARKLES = 10

/** Skew of the light sweep band (tan 20°). */
const SKEW_TAN = Math.tan((20 * Math.PI) / 180)
/** Corner brackets: offset outside the plot's bounding box and arm length (px). */
const BRACKET_X = 18
const BRACKET_Y = 6
const BRACKET_ARM = 16

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Board 3 · "Analysing effect", drawn over the map while the report generates.
 * Mounted for the generating stage, and kept FADE_OUT_MS after it, for the exit.
 */
export function AnalysingOverlay({ map }: { map: Map }) {
  const generating = useApp((s) => s.analysis.stage === 'generating' && s.analysis.vertices.length >= 3)
  // `session` re-keys the effect on each run, so the fade-in replays.
  const [p, setP] = useState({ on: generating, rendered: generating, session: 0 })
  if (generating !== p.on) setP({ on: generating, rendered: generating || p.rendered, session: generating ? p.session + 1 : p.session })

  useEffect(() => {
    if (p.on || !p.rendered) return
    const t = window.setTimeout(() => setP((s) => ({ ...s, rendered: false })), FADE_OUT_MS)
    return () => window.clearTimeout(t)
  }, [p.on, p.rendered])

  if (!p.rendered) return null
  return <Effect key={p.session} map={map} leaving={!generating} />
}

/**
 * One SVG over the whole map canvas. Plot geometry is written straight to the elements
 * (setAttribute) from MapLibre's own 'render' event, so it moves in the same frame as the
 * map: no React state per frame, no lag. All motion is CSS keyframes on transform and
 * opacity; sizes reach the keyframes through CSS variables set in the same callback.
 */
function Effect({ map, leaving }: { map: Map; leaving: boolean }) {
  const vertices = useApp((s) => s.analysis.vertices)
  const queue = useApp((s) => s.analysis.queue)
  const resolved = useApp((s) => s.analysis.resolved)
  // Finishing into the results: the outline settles to the solid ink line drawn by the map.
  const settle = useApp((s) => s.analysis.stage === 'results')
  const [reduced] = useState(prefersReducedMotion)
  // Staggered start per sparkle, fixed for the run (a new delay would jump a running animation).
  const [sparkleDelays] = useState(() => Array.from({ length: SPARKLES }, (_, i) => Math.round((i * SPARKLE_CYCLE_MS) / SPARKLES + Math.random() * 120)))
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')

  const svgRef = useRef<SVGSVGElement>(null)
  const sweepRef = useRef<SVGRectElement>(null)
  const scanRef = useRef<SVGGElement>(null)
  const bracketsRef = useRef<SVGPathElement>(null)
  const pillRef = useRef<HTMLDivElement>(null)

  // Layout effect: the first placement lands before paint, so nothing flashes at 0,0.
  useLayoutEffect(() => {
    const svg = svgRef.current
    if (!svg || vertices.length < 3) return
    const polys = Array.from(svg.querySelectorAll<SVGPathElement>('[data-poly]'))
    const scanLines = Array.from(svg.querySelectorAll<SVGLineElement>('[data-scan]'))
    const sparkEls = Array.from(svg.querySelectorAll<SVGGElement>('[data-spark]'))
    const sparks: LngLat[] = sparkEls.map(() => randomPointIn(vertices))
    let lastD = ''

    const placeSpark = (i: number) => {
      const q = map.project(sparks[i])
      sparkEls[i].setAttribute('transform', `translate(${q.x.toFixed(1)} ${q.y.toFixed(1)})`)
    }

    const place = () => {
      const pts = vertices.map((v) => map.project(v))
      const d = `M${pts.map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join('L')}Z`
      // 'render' also fires for tile loads with the camera still: skip the writes then.
      if (d === lastD) return
      lastD = d
      for (const el of polys) el.setAttribute('d', d)

      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
      for (const q of pts) {
        if (q.x < x0) x0 = q.x
        if (q.x > x1) x1 = q.x
        if (q.y < y0) y0 = q.y
        if (q.y > y1) y1 = q.y
      }
      const w = x1 - x0
      const h = y1 - y0

      // Sweep: a band 35% of the plot's width, skewed 20°, travelling from fully left of
      // the plot to fully right of it.
      const sweep = sweepRef.current
      if (sweep) {
        const band = Math.max(24, w * 0.35)
        const H = h + 40
        const k = (SKEW_TAN * H) / 2
        sweep.setAttribute('x', (x0 - band - k).toFixed(1))
        sweep.setAttribute('y', (y0 - 20).toFixed(1))
        sweep.setAttribute('width', band.toFixed(1))
        sweep.setAttribute('height', H.toFixed(1))
        sweep.style.setProperty('--sv-travel', `${(w + band + 2 * k).toFixed(1)}px`)
      }

      // Scan line: drawn along the top edge, translated down by the plot's height.
      for (const l of scanLines) {
        l.setAttribute('x1', (x0 - 20).toFixed(1))
        l.setAttribute('x2', (x1 + 20).toFixed(1))
        l.setAttribute('y1', y0.toFixed(1))
        l.setAttribute('y2', y0.toFixed(1))
      }
      scanRef.current?.style.setProperty('--scan-h', `${h.toFixed(1)}px`)

      const bx0 = x0 - BRACKET_X
      const bx1 = x1 + BRACKET_X
      const by0 = y0 - BRACKET_Y
      const by1 = y1 + BRACKET_Y
      const a = BRACKET_ARM
      bracketsRef.current?.setAttribute(
        'd',
        `M${bx0} ${by0 + a}v${-a}h${a}M${bx1 - a} ${by0}h${a}v${a}M${bx1} ${by1 - a}v${a}h${-a}M${bx0 + a} ${by1}h${-a}v${-a}`,
      )

      // Pill: centred on the plot, 16px above the brackets (its own CSS lifts it by its height).
      if (pillRef.current) pillRef.current.style.transform = `translate3d(${((x0 + x1) / 2).toFixed(1)}px, ${(by0 - 16).toFixed(1)}px, 0)`

      for (let i = 0; i < sparkEls.length; i++) placeSpark(i)
    }

    // Each sparkle moves to a new random spot between its flashes (it is at scale 0 then).
    const onIteration = (e: AnimationEvent) => {
      const i = Number((e.target as Element).getAttribute('data-spark-i'))
      if (!Number.isInteger(i) || !sparkEls[i]) return
      sparks[i] = randomPointIn(vertices)
      placeSpark(i)
    }

    place()
    map.on('render', place)
    map.on('resize', place)
    svg.addEventListener('animationiteration', onIteration)
    return () => {
      map.off('render', place)
      map.off('resize', place)
      svg.removeEventListener('animationiteration', onIteration)
    }
  }, [map, vertices])

  if (vertices.length < 3) return null

  const current = queue[Math.min(resolved, queue.length - 1)]
  const label = current ? `Analysing ${charById(current).title.toLowerCase()} · ${Math.min(resolved + 1, queue.length)} of ${queue.length}` : ''

  const ref = (name: string) => `${id}-${name}`
  const url = (name: string) => `url(#${ref(name)})`
  const fadeOut: CSSProperties = { opacity: leaving ? 0 : 1, transition: `opacity ${FADE_OUT_MS}ms ease-out` }
  // Filters measure in screen space over the whole canvas, so thin or moving shapes keep their blur.
  const filter = (name: string, std: number) => (
    <filter id={ref(name)} filterUnits="userSpaceOnUse" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation={std} />
    </filter>
  )

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      style={{ animation: `sv-fade-in ${FADE_IN_MS}ms ease-out both` }}
      aria-hidden
    >
      <svg ref={svgRef} className="absolute inset-0 size-full">
        <defs>
          <clipPath id={ref('clip')}>
            <path data-poly />
          </clipPath>
          <linearGradient id={ref('band')} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.9" />
            <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          {filter('blur3', 3)}
          {filter('blur4', 4)}
          {filter('blur6', 6)}
          {filter('blur8', 8)}
        </defs>

        <g style={{ ...fadeOut, willChange: 'opacity' }}>
          {/* d. Edge glow, outside the clip, breathing 0.6 ↔ 1 (static with reduced motion). */}
          <g className={reduced ? undefined : 'sv-breathe'}>
            <path data-poly fill="none" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="10" strokeLinejoin="round" filter={url('blur8')} />
            <path data-poly fill="none" stroke="#A9C2FF" strokeOpacity="0.6" strokeWidth="4" strokeLinejoin="round" filter={url('blur3')} />
          </g>

          <g clipPath={url('clip')}>
            {/* a. Luminous blue-white fill; a wide blurred stroke clipped inside the plot
                brightens the edges and fades toward the centre. */}
            <path data-poly fill="rgba(160,190,255,0.22)" />
            <path data-poly fill="none" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="32" strokeLinejoin="round" filter={url('blur8')} />

            {!reduced && (
              <>
                {/* b. Light sweep: diagonal white band, every 2.2 s. */}
                <rect ref={sweepRef} className="sv-sweep" fill={url('band')} filter={url('blur6')} style={{ animationDuration: `${CYCLE_MS}ms` }} />
                {/* c. Scan line: 12px soft glow behind a 2px line, half a cycle behind the sweep. */}
                <g ref={scanRef} className="sv-scan" style={{ animationDuration: `${CYCLE_MS}ms`, animationDelay: `${-CYCLE_MS / 2}ms` }}>
                  <line data-scan stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="12" filter={url('blur4')} />
                  <line data-scan stroke="#FFFFFF" strokeWidth="2" />
                </g>
              </>
            )}
          </g>

          {/* e. Sparkles along the edges and inside. Not clipped, so the ones on an edge stay whole. */}
          {!reduced &&
            sparkleDelays.map((delay, i) => (
              <g key={i} data-spark>
                <g className="sv-sparkle" data-spark-i={i} style={{ animationDuration: `${SPARKLE_CYCLE_MS}ms`, animationDelay: `${delay}ms` }}>
                  <circle r="5" fill="#FFFFFF" fillOpacity="0.35" filter={url('blur3')} />
                  <path d="M0 -4.5L1 -1L4.5 0L1 1L0 4.5L-1 1L-4.5 0L-1 -1Z" fill="#FFFFFF" />
                </g>
              </g>
            ))}

          {/* f. Corner brackets outside the bounding box, fading in once. */}
          <path
            ref={bracketsRef}
            fill="none"
            stroke="#1A1A1A"
            strokeWidth="2"
            strokeLinecap="round"
            style={{ animation: `sv-fade-in ${FADE_IN_MS}ms ease-out 120ms both` }}
          />
        </g>

        {/* Outline: soft ink while analysing, solid ink as it settles into the results. */}
        <path
          data-poly
          fill="none"
          strokeLinejoin="round"
          style={{
            stroke: settle ? '#1A1A1A' : 'rgba(26,26,26,0.45)',
            strokeWidth: settle ? 2 : 1.5,
            opacity: leaving && !settle ? 0 : 1,
            transition: `stroke ${FADE_OUT_MS}ms ease-out, stroke-width ${FADE_OUT_MS}ms ease-out, opacity ${FADE_OUT_MS}ms ease-out`,
          }}
        />
      </svg>

      {/* g. "Analysing … · 2 of 5" pill, following the plot's top centre. */}
      {label && (
        <div ref={pillRef} className="absolute left-0 top-0 will-change-transform" style={fadeOut}>
          <div className="[font-synthesis:none] flex items-center py-1.5 px-2.5 rounded-full gap-2 bg-ui-fg antialiased whitespace-nowrap -translate-x-1/2 -translate-y-full">
            <span className="rounded-full shrink-0 bg-[#7CE0A3] size-1.75" />
            <span className="font-medium text-white text-[11px]/3.5">{label}</span>
          </div>
        </div>
      )}
    </div>
  )
}

/* ---------- Geometry ---------- */

/** A random point on the plot: half the time on an edge, otherwise inside it. */
function randomPointIn(v: LngLat[]): LngLat {
  if (Math.random() < 0.5) {
    const i = Math.floor(Math.random() * v.length)
    const a = v[i]
    const b = v[(i + 1) % v.length]
    const t = Math.random()
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  }
  const xs = v.map((p) => p[0])
  const ys = v.map((p) => p[1])
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  for (let n = 0; n < 24; n++) {
    const p: LngLat = [minX + Math.random() * (maxX - minX), minY + Math.random() * (maxY - minY)]
    if (contains(v, p)) return p
  }
  return [xs.reduce((s, x) => s + x, 0) / v.length, ys.reduce((s, y) => s + y, 0) / v.length]
}

/** Ray casting point-in-polygon. */
function contains(v: LngLat[], [x, y]: LngLat): boolean {
  let inside = false
  for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
    const [xi, yi] = v[i]
    const [xj, yj] = v[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
