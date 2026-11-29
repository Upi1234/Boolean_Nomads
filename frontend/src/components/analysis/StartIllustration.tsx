import { useCallback, useEffect, useId, useLayoutEffect, useRef } from 'react'

/*
 * Illustration of the "Start analysis" card: a looping preview of what an analysis shows
 * (blue plot → red elevation → yellow grid → hold with shimmer → fade → repeat).
 *
 * One controller: every element gets a Web Animations track with the SAME duration (CYCLE_MS),
 * infinite iterations and one shared startTime; keyframe offsets come from the timeline below.
 * Pausing pauses every track, resuming re-syncs them to one currentTime, so the loop can't drift.
 *
 * Base styles are the complete picture, which is what reduced motion shows (no tracks created).
 */

/* ---------- Colours ---------- */

const PLOT_BLUE = '#2F6BFF'
const PLOT_FILL = 'rgba(47,107,255,0.14)'
const ELEV_RED = '#E5484D'
const ELEV_FILL = 'rgba(229,72,77,0.18)'
const GRID_YELLOW = '#F5B700'
const INK = '#1A1A1A'

/* ---------- Timeline (ms within one cycle) ---------- */

/** Delay after the card appears before the first cycle. */
export const ILLUSTRATION_DELAY_MS = 150
const CYCLE_MS = 6000

const PLOT_START = 200
const PLOT_DRAW_MS = 700
const PLOT_EASE: [number, number, number, number] = [0.42, 0, 0.58, 1] // ease-in-out
const VERTEX_POP_MS = 150
const PLOT_FILL_START = PLOT_START + PLOT_DRAW_MS // 900
const PLOT_FILL_MS = 250

const ELEV_START = 1400
const BUMP_MS = 260
const BUMP_STAGGER_MS = 90
const RINGS_START = 2150 // after the last bump settles
const RING_MS = 400
const RING_STAGGER_MS = 80

const GRID_START = 2800
const LINE_DRAW_MS = 600
const POLES_START = 2950
const POLE_MS = 120
const POLE_STAGGER_MS = 80
const SUBSTATION_START = 3350
const SUBSTATION_MS = 200
const BRANCH_START = 3550
const BRANCH_MS = 350
const EDGE_GLOW_START = 3900
const EDGE_GLOW_MS = 300

const HOLD_START = 4200
const SHIMMER_START = 4300
const SHIMMER_MS = 700

const FADE_START = 5400
const FADE_MS = 400

/** Chip highlight windows (layer currently animating). */
const CHIP_WINDOWS: [number, number][] = [
  [PLOT_START, ELEV_START],
  [ELEV_START, GRID_START],
  [GRID_START, HOLD_START],
  [HOLD_START, FADE_START],
]
const CHIP_FADE_MS = 150
const CHIP_DIM_OPACITY = 0.6

/* ---------- Geometry (360×190) ---------- */

export const ILLUSTRATION_W = 360
export const ILLUSTRATION_H = 190

/** Isometric hexagon, centred at (180, 86), corners in drawing order. */
const PLOT: [number, number][] = [
  [147, 57],
  [213, 57],
  [246, 86],
  [213, 115],
  [147, 115],
  [114, 86],
]
const PLOT_D = `M${PLOT.map(([x, y]) => `${x} ${y}`).join(' L')} Z`
/** Edge the power branch connects to (corner 2 → 3), and where it lands. */
const GLOW_EDGE_D = `M${PLOT[2].join(' ')} L${PLOT[3].join(' ')}`
const BRANCH_TARGET: [number, number] = [(PLOT[2][0] + PLOT[3][0]) / 2, (PLOT[2][1] + PLOT[3][1]) / 2]

/** Elevation bumps: base centre, width, height. The first is the tallest (rings centre on it). */
const BUMPS: [number, number, number, number][] = [
  [168, 82, 26, 18],
  [204, 98, 18, 11],
  [140, 100, 16, 8],
  [222, 74, 14, 7],
  [130, 76, 14, 9],
  [98, 114, 16, 8],
]
const RINGS: [number, number][] = [
  [20, 8],
  [30, 12],
  [40, 16],
]

/** Power line: from the right edge, running below the road (road: y = 175 − 0.222x). */
const lineY = (x: number) => 190 - (80 / 360) * x
const LINE_FROM = 362
const LINE_TO = 170
const POLES = [345, 285, 225, 170].map((x) => [x, lineY(x)] as [number, number])
/** The pole the branch leaves from (nearest the plot). */
const BRANCH_POLE = POLES[2]
const SUBSTATION = { x: 336, y: 123, size: 18 }
/** Shimmer band travel along its normal (hexagon half-extent + band half-width). */
const SHIMMER_TRAVEL = 90

const CHIPS = [
  { label: 'Plot', color: PLOT_BLUE },
  { label: 'Elevation', color: ELEV_RED },
  { label: 'Electricity', color: GRID_YELLOW },
  { label: '+5', color: null },
] as const

/* ---------- Timeline helpers ---------- */

type Step = [ms: number, frame: Keyframe]

const withoutEasing = ({ easing: _e, ...rest }: Keyframe): Keyframe => rest

/** Steps → keyframes over one cycle, holding the first/last values to the cycle's edges. */
function track(steps: Step[]): Keyframe[] {
  const frames = steps.map(([t, k]) => ({ ...k, offset: t / CYCLE_MS }))
  if (steps[0][0] > 0) frames.unshift({ ...withoutEasing(steps[0][1]), offset: 0 })
  const last = steps[steps.length - 1]
  if (last[0] < CYCLE_MS) frames.push({ ...withoutEasing(last[1]), offset: 1 })
  return frames
}

const pop = (t: number, ms: number, from = 'scale(0)'): Step[] => [
  [t, { transform: from, easing: 'ease-out' }],
  [t + ms * 0.6, { transform: 'scale(1.15)', easing: 'ease-in-out' }],
  [t + ms, { transform: 'scale(1)' }],
]

const draw = (len: number, t: number, ms: number, easing: string): Step[] => [
  [t, { strokeDasharray: `${len} ${len}`, strokeDashoffset: len, easing }],
  [t + ms, { strokeDasharray: `${len} ${len}`, strokeDashoffset: 0 }],
]

const fadeIn = (t: number, ms: number, to = 1): Step[] => [
  [t, { opacity: 0, easing: 'ease-out' }],
  [t + ms, { opacity: to }],
]

const bezier = (s: number, p1: number, p2: number) => 3 * (1 - s) ** 2 * s * p1 + 3 * (1 - s) * s * s * p2 + s ** 3

/** Time fraction at which an eased draw reaches `progress` (inverts the cubic-bezier). */
function timeAtProgress(progress: number, [x1, y1, x2, y2]: typeof PLOT_EASE) {
  let lo = 0
  let hi = 1
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2
    if (bezier(mid, y1, y2) < progress) lo = mid
    else hi = mid
  }
  return bezier(lo, x1, x2)
}

/** Fraction of the outline at which each corner is reached. */
const CORNER_FRACTIONS = (() => {
  const seg = PLOT.map(([x, y], i) => {
    const [nx, ny] = PLOT[(i + 1) % PLOT.length]
    return Math.hypot(nx - x, ny - y)
  })
  const total = seg.reduce((a, b) => a + b, 0)
  let acc = 0
  return seg.map((len) => {
    const f = acc / total
    acc += len
    return f
  })
})()

const CHIP_SHADOW = '0px 1px 3px #0000001F'
const chipActive = (color: string): Keyframe => ({ opacity: 1, boxShadow: `0 0 0 1.5px ${color}66, ${CHIP_SHADOW}` })
const chipIdle = (color: string): Keyframe => ({ opacity: CHIP_DIM_OPACITY, boxShadow: `0 0 0 1.5px ${color}00, ${CHIP_SHADOW}` })

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Scale/pop from the element's own centre, or rise from its base. */
const FROM_CENTRE = { transformBox: 'fill-box', transformOrigin: 'center' } as const
const FROM_BASE = { transformBox: 'fill-box', transformOrigin: '50% 100%' } as const

const bumpPath = ([x, y, w, h]: (typeof BUMPS)[number]) =>
  `M${x - w / 2} ${y} C ${x - w / 4} ${y}, ${x - w / 6} ${y - h}, ${x} ${y - h} S ${x + w / 4} ${y}, ${x + w / 2} ${y} Z`

/* ---------- Component ---------- */

export function StartIllustration({ paused = false }: { paused?: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const clipId = `sv-plot-clip-${uid}`
  const gradId = `sv-shimmer-${uid}`
  const maskId = `sv-branch-mask-${uid}`

  const layers = useRef<(SVGGElement | null)[]>([])
  const plotFill = useRef<SVGPathElement>(null)
  const outline = useRef<SVGPathElement>(null)
  const vertices = useRef<(SVGCircleElement | null)[]>([])
  const bumps = useRef<(SVGPathElement | null)[]>([])
  const rings = useRef<(SVGEllipseElement | null)[]>([])
  const powerLine = useRef<SVGPathElement>(null)
  const poles = useRef<(SVGCircleElement | null)[]>([])
  const substation = useRef<SVGGElement>(null)
  const branchMask = useRef<SVGPathElement>(null)
  const edgeGlow = useRef<SVGPathElement>(null)
  const shimmer = useRef<SVGRectElement>(null)
  const chips = useRef<(HTMLDivElement | null)[]>([])

  const anims = useRef<Animation[]>([])
  const isPaused = useRef(false)
  const hovered = useRef(false)
  const pausedProp = useRef(paused)
  pausedProp.current = paused

  /** Pauses on hover, hidden tab or card closing; resumes all tracks at one currentTime. */
  const syncPlayState = useCallback(() => {
    const list = anims.current
    if (!list.length) return
    const shouldPause = pausedProp.current || hovered.current || document.visibilityState === 'hidden'
    if (shouldPause === isPaused.current) return
    isPaused.current = shouldPause
    if (shouldPause) {
      list.forEach((a) => a.pause())
    } else {
      const t = list[0].currentTime
      list.forEach((a) => {
        a.currentTime = t
        a.play()
      })
    }
  }, [])

  useLayoutEffect(() => {
    if (prefersReducedMotion()) return
    const list: Animation[] = []
    const add = (el: Element | null, steps: Step[]) => {
      if (el) list.push(el.animate(track(steps), { duration: CYCLE_MS, iterations: Infinity, fill: 'both' }))
    }
    const easeCss = `cubic-bezier(${PLOT_EASE.join(', ')})`

    // Layers: visible all cycle, fade out together, and come back while their contents are reset.
    layers.current.forEach((el) =>
      add(el, [
        [0, { opacity: 1 }],
        [FADE_START, { opacity: 1, easing: 'ease-in' }],
        [FADE_START + FADE_MS, { opacity: 0 }],
      ]),
    )

    // 1 · Blue plot
    if (outline.current) add(outline.current, draw(outline.current.getTotalLength(), PLOT_START, PLOT_DRAW_MS, easeCss))
    vertices.current.forEach((el, i) => add(el, pop(PLOT_START + timeAtProgress(CORNER_FRACTIONS[i], PLOT_EASE) * PLOT_DRAW_MS, VERTEX_POP_MS)))
    add(plotFill.current, fadeIn(PLOT_FILL_START, PLOT_FILL_MS))

    // 2 · Red elevation
    bumps.current.forEach((el, i) => {
      const t = ELEV_START + i * BUMP_STAGGER_MS
      add(el, [
        [t, { transform: 'scaleY(0)', easing: 'ease-out' }],
        [t + BUMP_MS * 0.7, { transform: 'scaleY(1.12)', easing: 'ease-in-out' }],
        [t + BUMP_MS, { transform: 'scaleY(1)' }],
      ])
    })
    rings.current.forEach((el, i) => {
      const t = RINGS_START + i * RING_STAGGER_MS
      add(el, [
        [t, { opacity: 0, transform: 'scale(0.6)', easing: 'ease-out' }],
        [t + RING_MS, { opacity: 0.7, transform: 'scale(1)' }],
      ])
    })

    // 3 · Yellow grid (the line's path starts at the right edge, so it draws in from the right)
    if (powerLine.current) add(powerLine.current, draw(powerLine.current.getTotalLength(), GRID_START, LINE_DRAW_MS, 'ease-out'))
    poles.current.forEach((el, i) => add(el, pop(POLES_START + i * POLE_STAGGER_MS, POLE_MS)))
    add(substation.current, pop(SUBSTATION_START, SUBSTATION_MS))
    if (branchMask.current) add(branchMask.current, draw(branchMask.current.getTotalLength(), BRANCH_START, BRANCH_MS, 'ease-in-out'))
    add(edgeGlow.current, [
      [EDGE_GLOW_START, { opacity: 0, easing: 'ease-out' }],
      [EDGE_GLOW_START + EDGE_GLOW_MS * 0.35, { opacity: 0.9, easing: 'ease-in' }],
      [EDGE_GLOW_START + EDGE_GLOW_MS, { opacity: 0 }],
    ])

    // 4 · Hold: one shimmer pass across the plot
    add(shimmer.current, [
      [0, { opacity: 0, transform: `translateX(${-SHIMMER_TRAVEL}px)` }],
      [SHIMMER_START, { opacity: 0, transform: `translateX(${-SHIMMER_TRAVEL}px)` }],
      [SHIMMER_START, { opacity: 1, transform: `translateX(${-SHIMMER_TRAVEL}px)`, easing: 'ease-in-out' }],
      [SHIMMER_START + SHIMMER_MS, { opacity: 1, transform: `translateX(${SHIMMER_TRAVEL}px)` }],
      [SHIMMER_START + SHIMMER_MS, { opacity: 0, transform: `translateX(${SHIMMER_TRAVEL}px)` }],
    ])

    // Chips: highlighted while their layer animates.
    chips.current.forEach((el, i) => {
      const color = CHIPS[i].color ?? INK
      const [from, to] = CHIP_WINDOWS[i]
      add(el, [
        [0, chipIdle(color)],
        [from, { ...chipIdle(color), easing: 'ease-out' }],
        [from + CHIP_FADE_MS, chipActive(color)],
        [to, { ...chipActive(color), easing: 'ease-in' }],
        [to + CHIP_FADE_MS, chipIdle(color)],
      ])
    })

    // One shared start time for every track.
    const start = (document.timeline.currentTime as number) + ILLUSTRATION_DELAY_MS
    list.forEach((a) => (a.startTime = start))
    anims.current = list
    isPaused.current = false
    syncPlayState()

    return () => {
      list.forEach((a) => a.cancel())
      anims.current = []
    }
  }, [syncPlayState])

  useEffect(() => {
    document.addEventListener('visibilitychange', syncPlayState)
    return () => document.removeEventListener('visibilitychange', syncPlayState)
  }, [syncPlayState])

  useEffect(syncPlayState, [paused, syncPlayState])

  const onPointerEnter = () => {
    hovered.current = true
    syncPlayState()
  }
  const onPointerLeave = () => {
    hovered.current = false
    syncPlayState()
  }

  const layerRef = (i: number) => (el: SVGGElement | null) => {
    layers.current[i] = el
  }
  const [tallX, tallY] = BUMPS[0]

  return (
    <div
      aria-hidden
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      className="relative shrink-0"
      style={{ width: ILLUSTRATION_W, height: ILLUSTRATION_H }}
    >
      <svg
        width={ILLUSTRATION_W}
        height={ILLUSTRATION_H}
        viewBox={`0 0 ${ILLUSTRATION_W} ${ILLUSTRATION_H}`}
        xmlns="http://www.w3.org/2000/svg"
        className="block"
      >
        <defs>
          <clipPath id={clipId}>
            <path d={PLOT_D} />
          </clipPath>
          <linearGradient id={gradId} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.8" />
            <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          {/* Reveals the dashed branch as a solid stroke draws along it. */}
          <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width={ILLUSTRATION_W} height={ILLUSTRATION_H}>
            <path ref={branchMask} d={`M${BRANCH_POLE.join(' ')} L${BRANCH_TARGET.join(' ')}`} fill="none" stroke="#FFFFFF" strokeWidth="5" />
          </mask>
        </defs>

        {/* Static scenery (unchanged from Paper) */}
        <rect width="360" height="190" fill="#EAEAE6" />
        <path d="M-10 60 C 80 40, 160 80, 250 55 S 340 40, 370 50" fill="none" stroke="#D9DAD3" />
        <path d="M-10 100 C 80 80, 170 120, 260 95 S 340 82, 370 90" fill="none" stroke="#D9DAD3" />
        <path d="M-10 140 C 90 120, 180 160, 270 135 S 345 122, 370 130" fill="none" stroke="#D9DAD3" />
        <path d="M0 175 L360 95" fill="none" stroke="#FFFFFF" strokeWidth="16" />
        <path d="M38 52 l26 -14 26 14 -26 14z" fill="#F7F7F5" />
        <path d="M38 52 v18 l26 14 v-18z" fill="#DCDCD6" />
        <path d="M90 52 v18 l-26 14 v-18z" fill="#CFCFC8" />
        <path d="M270 40 l22 -12 22 12 -22 12z" fill="#F7F7F5" />
        <path d="M270 40 v16 l22 12 v-16z" fill="#DCDCD6" />
        <path d="M314 40 v16 l-22 12 v-16z" fill="#CFCFC8" />
        <path d="M286 150 l20 -11 20 11 -20 11z" fill="#F7F7F5" />
        <path d="M286 150 v14 l20 11 v-14z" fill="#DCDCD6" />
        <path d="M326 150 v14 l-20 11 v-14z" fill="#CFCFC8" />

        {/* Plot fill (under the elevation marks) */}
        <g ref={layerRef(0)}>
          <path ref={plotFill} d={PLOT_D} fill={PLOT_FILL} />
        </g>

        {/* Elevation: contour rings around the tallest bump, then the bumps */}
        <g ref={layerRef(1)}>
          {RINGS.map(([rx, ry], i) => (
            <ellipse
              key={i}
              ref={(el) => {
                rings.current[i] = el
              }}
              cx={tallX}
              cy={tallY}
              rx={rx}
              ry={ry}
              fill="none"
              stroke={ELEV_RED}
              strokeWidth="1"
              style={{ ...FROM_CENTRE, opacity: 0.7 }}
            />
          ))}
          {BUMPS.map((b, i) => (
            <path
              key={i}
              ref={(el) => {
                bumps.current[i] = el
              }}
              d={bumpPath(b)}
              fill={ELEV_FILL}
              stroke={ELEV_RED}
              strokeWidth="1.25"
              strokeLinejoin="round"
              style={FROM_BASE}
            />
          ))}
        </g>

        {/* Shimmer band, clipped to the plot: rotated 45°, travels top-left → bottom-right */}
        <g clipPath={`url(#${clipId})`}>
          <g transform="translate(180 86) rotate(45)">
            <rect ref={shimmer} x="-30" y="-150" width="60" height="300" fill={`url(#${gradId})`} style={{ opacity: 0 }} />
          </g>
        </g>

        {/* Plot outline + vertices */}
        <g ref={layerRef(2)}>
          <path ref={outline} d={PLOT_D} fill="none" stroke={PLOT_BLUE} strokeWidth="2" strokeLinejoin="round" />
          {PLOT.map(([cx, cy], i) => (
            <circle
              key={i}
              ref={(el) => {
                vertices.current[i] = el
              }}
              cx={cx}
              cy={cy}
              r="4"
              fill="#FFFFFF"
              stroke={PLOT_BLUE}
              strokeWidth="2"
              style={FROM_CENTRE}
            />
          ))}
        </g>

        {/* Electricity */}
        <g ref={layerRef(3)}>
          <path
            ref={powerLine}
            d={`M${LINE_FROM} ${lineY(LINE_FROM)} L${LINE_TO} ${lineY(LINE_TO)}`}
            fill="none"
            stroke={GRID_YELLOW}
            strokeWidth="1.5"
            // Butt caps: a round cap would show as a dot while the dash is still zero-length.
          />
          <path
            d={`M${BRANCH_POLE.join(' ')} L${BRANCH_TARGET.join(' ')}`}
            fill="none"
            stroke={GRID_YELLOW}
            strokeWidth="1.5"
            strokeDasharray="3 3"
            mask={`url(#${maskId})`}
          />
          <path ref={edgeGlow} d={GLOW_EDGE_D} fill="none" stroke={GRID_YELLOW} strokeWidth="5" strokeLinecap="round" style={{ opacity: 0 }} />
          <g ref={substation} style={FROM_CENTRE}>
            <path d={`M${POLES[0][0]} ${POLES[0][1]} V${SUBSTATION.y}`} stroke={GRID_YELLOW} strokeWidth="1.5" />
            <rect x={SUBSTATION.x} y={SUBSTATION.y} width={SUBSTATION.size} height={SUBSTATION.size} rx="4" fill={GRID_YELLOW} />
            <svg x={SUBSTATION.x + 3} y={SUBSTATION.y + 3} width="12" height="12" viewBox="0 0 24 24">
              <path d="M13 2L5 13h6l-1 9 8-11h-6z" fill="#FFFFFF" />
            </svg>
          </g>
          {POLES.map(([cx, cy], i) => (
            <circle
              key={i}
              ref={(el) => {
                poles.current[i] = el
              }}
              cx={cx}
              cy={cy}
              r="3"
              fill={GRID_YELLOW}
              stroke="#FFFFFF"
              strokeWidth="1"
              style={FROM_CENTRE}
            />
          ))}
        </g>
      </svg>

      {/* Chips overlap the illustration's bottom edge (Paper: -30px margin under the 190px art). */}
      <div className="absolute left-4 top-40 flex gap-1.5">
        {CHIPS.map(({ label, color }, i) => (
          <div
            key={label}
            ref={(el) => {
              chips.current[i] = el
            }}
            className="flex items-center py-1 px-2 rounded-full gap-1.25 bg-white"
            // Base = active (the reduced-motion state); the loop dims chips outside their window.
            style={{ boxShadow: `0 0 0 1.5px ${color ?? INK}66, ${CHIP_SHADOW}` }}
          >
            {color && <span className="size-1.5 rounded-full shrink-0" style={{ background: color }} />}
            <span className="font-medium text-black text-[10px]/3">{label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
