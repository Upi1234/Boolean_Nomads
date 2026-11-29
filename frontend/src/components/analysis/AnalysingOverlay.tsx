import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { Map } from 'maplibre-gl'
import { useApp } from '../../store'
import { charById } from '../../data/analysis'
import { SpinnerIcon } from '../icons'
import { RESULTS_FADE_MS, easeInOutSine } from '../../lib/ease'

/* ---------- Look ---------- */

const BORDER = '#3D3D3D'
/** The results outline (lib/analysisMap.ts): the border eases into it as the results fade in. */
const INK = [0x1a, 0x1a, 0x1a]
const GREY = [0x3d, 0x3d, 0x3d]
const LIGHT = '#FFF8EC'

/* ---------- Timings (ms) ---------- */

/** The glow starts once the border is on screen. */
const GLOW_DELAY_MS = 150
const GLOW_IN_MS = 900
/** Glow out, border into the results outline: the same span as the results fade-in. */
const EXIT_MS = RESULTS_FADE_MS
const BREATHE_MS = 4500
const LAP_MS = 7000
/** The travelling light's share of the perimeter. */
const DASH = 0.16

/** Travelling light: three stacked copies of the dash, so its ends fade out like real light. */
const DASH_LAYERS = [
  { width: 2, blur: 0.5, opacity: 0.9 },
  { width: 5, blur: 2.5, opacity: 0.45 },
  { width: 9, blur: 5, opacity: 0.2 },
]
/** Filter regions reach this far (px) past the plot's box: enough for the widest blur. */
const BLUR_MARGIN = 40

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)

/**
 * The plot's "generating report" glow, drawn over the map while the report generates.
 * Mounted for the generating stage, and kept EXIT_MS after it, for the exit.
 */
export function AnalysingOverlay({ map }: { map: Map }) {
  const generating = useApp((s) => s.analysis.stage === 'generating' && s.analysis.vertices.length >= 3)
  // `session` re-keys the effect on each run, so the entrance replays.
  const [p, setP] = useState({ on: generating, rendered: generating, session: 0 })
  if (generating !== p.on) setP({ on: generating, rendered: generating || p.rendered, session: generating ? p.session + 1 : p.session })

  useEffect(() => {
    if (p.on || !p.rendered) return
    const t = window.setTimeout(() => setP((s) => ({ ...s, rendered: false })), EXIT_MS + 50)
    return () => window.clearTimeout(t)
  }, [p.on, p.rendered])

  if (!p.rendered) return null
  return <Effect key={p.session} map={map} leaving={!generating} />
}

/**
 * One SVG over the map canvas; every layer is the same plot path. Geometry is written straight
 * to the elements from MapLibre's own 'render' event, so it moves in the same frame as the map.
 * Opacities and the light's position are computed from performance.now() in one
 * requestAnimationFrame loop (no React state per frame, no per-frame increments).
 */
function Effect({ map, leaving }: { map: Map; leaving: boolean }) {
  const vertices = useApp((s) => s.analysis.vertices)
  const queue = useApp((s) => s.analysis.queue)
  const resolved = useApp((s) => s.analysis.resolved)
  // Finishing into the results: the border eases into the results outline drawn by the map.
  const settle = useApp((s) => s.analysis.stage === 'results')
  const [reduced] = useState(prefersReducedMotion)
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')

  const svgRef = useRef<SVGSVGElement>(null)
  const pillRef = useRef<HTMLDivElement>(null)
  // Read by the frame loop.
  const leftAt = useRef<number | null>(null)
  const settleRef = useRef(settle)
  const kick = useRef<() => void>(() => {})

  useEffect(() => {
    settleRef.current = settle
  }, [settle])
  useEffect(() => {
    if (leaving && leftAt.current === null) {
      leftAt.current = performance.now()
      kick.current()
    }
  }, [leaving])

  // Layout effect: the first placement lands before paint, so nothing flashes at 0,0.
  useLayoutEffect(() => {
    const svg = svgRef.current
    if (!svg || vertices.length < 3) return
    const q = <T extends Element>(sel: string) => Array.from(svg.querySelectorAll<T>(sel))
    const polys = q<SVGPathElement>('[data-poly]')
    const filters = q<SVGFilterElement>('filter')
    const border = svg.querySelector<SVGPathElement>('[data-border]')!
    const fill = svg.querySelector<SVGPathElement>('[data-fill]')!
    const halo = svg.querySelector<SVGPathElement>('[data-halo]')!
    const inner = svg.querySelector<SVGPathElement>('[data-inner]')
    const dashes = q<SVGPathElement>('[data-dash]')
    const dashGroup = svg.querySelector<SVGGElement>('[data-dashes]')
    const startedAt = performance.now()
    let perimeter = 0
    let lastD = ''

    /** The light's place on the border: a fraction of a lap, so it is the same at every zoom. */
    const paintDash = (now: number) => {
      if (!dashes.length || perimeter <= 0) return
      const lap = ((now - startedAt) % LAP_MS) / LAP_MS
      const offset = (-lap * perimeter).toFixed(2)
      for (const el of dashes) el.setAttribute('stroke-dashoffset', offset)
    }

    const place = () => {
      const pts = vertices.map((v) => map.project(v))
      const d = `M${pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}Z`
      // 'render' also fires for tile loads with the camera still: skip the writes then.
      if (d === lastD) return
      lastD = d
      for (const el of polys) el.setAttribute('d', d)

      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
      for (const p of pts) {
        if (p.x < x0) x0 = p.x
        if (p.x > x1) x1 = p.x
        if (p.y < y0) y0 = p.y
        if (p.y > y1) y1 = p.y
      }
      // Blur only around the plot, not over the whole canvas.
      for (const f of filters) {
        f.setAttribute('x', (x0 - BLUR_MARGIN).toFixed(0))
        f.setAttribute('y', (y0 - BLUR_MARGIN).toFixed(0))
        f.setAttribute('width', (x1 - x0 + 2 * BLUR_MARGIN).toFixed(0))
        f.setAttribute('height', (y1 - y0 + 2 * BLUR_MARGIN).toFixed(0))
      }

      // Perimeter in screen px, so the light keeps its share of the border at every zoom.
      if (dashes.length) {
        perimeter = dashes[0].getTotalLength()
        const on = (DASH * perimeter).toFixed(2)
        const off = ((1 - DASH) * perimeter).toFixed(2)
        for (const el of dashes) el.setAttribute('stroke-dasharray', `${on} ${off}`)
        paintDash(performance.now())
      }

      // Pill: centred on the plot, 14px above it (its own CSS lifts it by its height).
      if (pillRef.current) pillRef.current.style.transform = `translate3d(${((x0 + x1) / 2).toFixed(1)}px, ${(y0 - 14).toFixed(1)}px, 0)`
    }

    /** One frame; returns whether another is needed. */
    const frame = (now: number) => {
      const enter = easeInOutSine(clamp01((now - startedAt - GLOW_DELAY_MS) / GLOW_IN_MS))
      const exit = leftAt.current === null ? 0 : easeInOutSine(clamp01((now - leftAt.current) / EXIT_MS))
      const glow = enter * (1 - exit)

      if (reduced) {
        halo.setAttribute('opacity', (0.18 * glow).toFixed(3))
      } else {
        // 0 → 1 → 0 over one breath; a cosine, so it is smooth at both ends and loops without a seam.
        const b = 0.5 - 0.5 * Math.cos((2 * Math.PI * (now - startedAt)) / BREATHE_MS)
        halo.setAttribute('opacity', ((0.1 + 0.18 * b) * glow).toFixed(3))
        // Half the breathing: ±25% around 0.08 (the halo swings about ±47%).
        inner?.setAttribute('opacity', (0.08 * (0.75 + 0.5 * b) * glow).toFixed(3))
        dashGroup?.setAttribute('opacity', glow.toFixed(3))
        paintDash(now)
      }

      // Exit: the fill fades out as the map's plot fill fades in; the border becomes the results
      // outline (ink, 2px) when the results follow, or fades out when the run was cancelled.
      fill.setAttribute('opacity', (1 - exit).toFixed(3))
      if (pillRef.current) pillRef.current.style.opacity = glow.toFixed(3)
      if (settleRef.current) {
        const c = GREY.map((g, i) => Math.round(g + (INK[i] - g) * exit))
        border.setAttribute('stroke', `rgb(${c.join(',')})`)
        border.setAttribute('stroke-width', (1.5 + 0.5 * exit).toFixed(3))
        border.setAttribute('opacity', '1')
      } else {
        border.setAttribute('opacity', (1 - exit).toFixed(3))
      }

      if (leftAt.current !== null) return exit < 1
      // Reduced motion is still once the halo is in.
      return !reduced || enter < 1
    }

    let raf = 0
    const loop = () => {
      raf = 0
      if (frame(performance.now()) && !document.hidden) raf = requestAnimationFrame(loop)
    }
    kick.current = () => {
      if (!raf && !document.hidden) raf = requestAnimationFrame(loop)
    }
    // Paused while the browser tab is hidden; time-based, so it resumes in the right place.
    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf)
        raf = 0
      } else kick.current()
    }

    place()
    frame(performance.now())
    kick.current()
    map.on('render', place)
    map.on('resize', place)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelAnimationFrame(raf)
      kick.current = () => {}
      map.off('render', place)
      map.off('resize', place)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [map, vertices, reduced])

  if (vertices.length < 3) return null

  const current = queue[Math.min(resolved, queue.length - 1)]
  const step = current ? charById(current).analysingHint : ''

  const ref = (name: string) => `${id}-${name}`
  const url = (name: string) => `url(#${ref(name)})`
  // Regions are written in screen px from the render callback (around the plot only).
  const blur = (name: string, std: number) => (
    <filter key={name} id={ref(name)} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
      <feGaussianBlur stdDeviation={std} />
    </filter>
  )

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      <svg ref={svgRef} className="absolute inset-0 size-full" style={{ willChange: 'transform' }}>
        <defs>
          <clipPath id={ref('clip')}>
            <path data-poly />
          </clipPath>
          {blur('halo', 6)}
          {blur('inner', 8)}
          {DASH_LAYERS.map((l, i) => blur(`dash${i}`, l.blur))}
        </defs>

        <path data-poly data-fill fill="#1A1A1A" fillOpacity="0.04" />
        {/* The border: constant underneath every glow layer. */}
        <path data-poly data-border fill="none" stroke={BORDER} strokeWidth="1.5" strokeLinejoin="round" />

        {/* 1. Halo, breathing (static with reduced motion). */}
        <path data-poly data-halo fill="none" stroke={LIGHT} strokeWidth="10" strokeLinejoin="round" filter={url('halo')} opacity="0" />

        {!reduced && (
          <>
            {/* 3. Inner light: lit from the edges, clipped to the inside of the plot. */}
            <g clipPath={url('clip')}>
              <path data-poly data-inner fill="none" stroke={LIGHT} strokeWidth="14" strokeLinejoin="round" filter={url('inner')} opacity="0" />
            </g>
            {/* 2. Travelling light: the widest, softest copy underneath. */}
            <g data-dashes opacity="0">
              {DASH_LAYERS.map((l, i) => ({ l, i }))
                .reverse()
                .map(({ l, i }) => (
                  <path
                    key={i}
                    data-poly
                    data-dash
                    fill="none"
                    stroke={LIGHT}
                    strokeWidth={l.width}
                    strokeOpacity={l.opacity}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    filter={url(`dash${i}`)}
                  />
                ))}
            </g>
          </>
        )}
      </svg>

      {/* "Analysing plot… · Flood zones", following the plot's top centre. */}
      <div
        ref={pillRef}
        className="absolute left-0 top-0 will-change-transform"
        style={{ opacity: 0 }}
      >
        <div className="[font-synthesis:none] flex items-center gap-1.5 py-1.5 px-3 rounded-full bg-white antialiased whitespace-nowrap text-xs/4 [box-shadow:#0000000F_0px_0px_0.5px,#00000014_0px_2px_8px] -translate-x-1/2 -translate-y-full">
          <SpinnerIcon size={12} />
          <span className="font-medium text-ui-fg">Analysing plot…</span>
          {step && <span className="text-ui-fg-muted">· {step}</span>}
        </div>
      </div>
    </div>
  )
}
