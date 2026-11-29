/* SVG icons copied from the Paper file "Smart valley" (page "App shell"). */

interface IconProps {
  size?: number
  color?: string
  /** In 24-unit viewBox units. 1.5 by default; 1.25 for the 22–24px toolbar icons. */
  strokeWidth?: number
  className?: string
}

const svg = (size: number, className = '') => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  xmlns: 'http://www.w3.org/2000/svg',
  className: `inline-block shrink-0 ${className}`,
  'aria-hidden': true,
})

/** Default icon stroke; active icons pass var(--ui-fg). */
const INK = 'var(--ui-icon)'
const SW = 1.5

export function LogoIcon({ size = 14, color = '#FFFFFF', className }: IconProps) {
  return (
    <svg {...svg(size, className)} viewBox="0 0 16 16">
      <path d="M2 12 L6 6 L9 9 L14 3" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function PanelToggleIcon({ size = 18, color = INK, strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke={color} strokeWidth={strokeWidth} />
      <path d="M9 5v14" fill="none" stroke={color} strokeWidth={strokeWidth} />
    </svg>
  )
}

/** Small chevron next to toolbar tools. */
export function CaretIcon({ size = 10, color = INK, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path d="M6 9l6 6 6-6" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function ChevronDownIcon({ size = 14, color = INK, strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path d="M7 10l5 5 5-5" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function CheckIcon({ size = 12, color = 'var(--ui-fg)', className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/* ---------- Toolbar ---------- */

export function SelectIcon({ size = 22, color = INK, strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path d="M5 3l14 8-6.2 1.8L10 19z" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    </svg>
  )
}

export function DrawPlotIcon({ size = 22, color = INK, strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path d="M5 7l9-3 6 8-5 8-10-3z" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
      <circle cx="5" cy="7" r="1.6" fill="none" stroke={color} strokeWidth={strokeWidth} />
      <circle cx="14" cy="4" r="1.6" fill="none" stroke={color} strokeWidth={strokeWidth} />
      <circle cx="20" cy="12" r="1.6" fill="none" stroke={color} strokeWidth={strokeWidth} />
      <circle cx="15" cy="20" r="1.6" fill="none" stroke={color} strokeWidth={strokeWidth} />
      <circle cx="5" cy="17" r="1.6" fill="none" stroke={color} strokeWidth={strokeWidth} />
    </svg>
  )
}

export function MeasureIcon({ size = 22, color = INK, strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <rect x="2.5" y="8" width="19" height="8" rx="1.5" fill="none" stroke={color} strokeWidth={strokeWidth} />
      <path d="M6.5 8v3M10 8v4.5M13.5 8v3M17 8v4.5" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </svg>
  )
}

export function CommentIcon({ size = 22, color = INK, strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path
        d="M12 4c4.7 0 8.5 3.4 8.5 7.6S16.7 19.2 12 19.2c-1 0-2-.15-2.9-.45L4 20.5l1.5-4A7.3 7.3 0 013.5 11.6C3.5 7.4 7.3 4 12 4z"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function NoteIcon({ size = 22, color = INK, strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path d="M5 4h14v10l-6 6H5z" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
      <path d="M13 20v-6h6" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    </svg>
  )
}

/* ---------- View switch ---------- */

export function MapIcon({ size = 20, color = 'var(--ui-fg-muted)', strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
      <path d="M9 4v14M15 6v14" fill="none" stroke={color} strokeWidth={strokeWidth} />
    </svg>
  )
}

export function GlobeIcon({ size = 20, color = 'var(--ui-fg-muted)', strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <circle cx="12" cy="12" r="8.5" fill="none" stroke={color} strokeWidth={strokeWidth} />
      <path
        d="M3.5 12h17M12 3.5c2.4 2.4 3.5 5.3 3.5 8.5s-1.1 6.1-3.5 8.5c-2.4-2.4-3.5-5.3-3.5-8.5s1.1-6.1 3.5-8.5z"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
      />
    </svg>
  )
}

/* ---------- Plots ---------- */

/** Plot polygon (project tabs). */
export function PlotIcon({ size = 20, color = INK, strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path d="M5 7l9-3 6 8-5 8-10-3z" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    </svg>
  )
}

/* ---------- Left panel ---------- */

export function SearchIcon({ size = 15, color = INK, strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <circle cx="11" cy="11" r="6.5" fill="none" stroke={color} strokeWidth={strokeWidth} />
      <path d="M16 16l4 4" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </svg>
  )
}

export function PlusIcon({ size = 15, color = INK, strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path d="M12 5v14M5 12h14" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </svg>
  )
}


/* ---------- Tab bar and Dashboard ---------- */

export function MenuIcon({ size = 18, color = INK, strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </svg>
  )
}

export function GridIcon({ size = 16, color = INK, strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" fill="none" stroke={color} strokeWidth={strokeWidth} />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" fill="none" stroke={color} strokeWidth={strokeWidth} />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" fill="none" stroke={color} strokeWidth={strokeWidth} />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" fill="none" stroke={color} strokeWidth={strokeWidth} />
    </svg>
  )
}

export function CloseIcon({ size = 12, color = INK, strokeWidth = 1.8, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path d="M6 6l12 12M18 6L6 18" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </svg>
  )
}

export function MoreIcon({ size = 16, color = INK, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <circle cx="6" cy="12" r="1.5" fill={color} />
      <circle cx="12" cy="12" r="1.5" fill={color} />
      <circle cx="18" cy="12" r="1.5" fill={color} />
    </svg>
  )
}

/* ---------- Left column ---------- */

export function ChevronRightIcon({ size = 16, color = INK, strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path d="M9.5 6l6 6-6 6" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function RefreshIcon({ size = 20, color = INK, strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path d="M19.5 12a7.5 7.5 0 11-2.2-5.3M19.5 4.5v3.8h-3.8" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Small ring spinner (spins via .sv-spin). */
export function SpinnerIcon({ size = 12, color = 'var(--ui-fg-muted)', className = '' }: IconProps) {
  return (
    <svg {...svg(size, `sv-spin ${className}`)}>
      <circle cx="12" cy="12" r="9" fill="none" stroke="var(--ui-track)" strokeWidth="3" />
      <path d="M12 3a9 9 0 019 9" fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

/* ---------- Left column rows (16px) ---------- */

/** Document with a folded corner (report rows). */
export function DocIcon({ size = 16, color = INK, strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path d="M6.5 3.5h7.5l4.5 4.5v12.5h-12z" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
      <path d="M13.5 3.5V8.5h5M9 13h6M9 16.5h4" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Hexagon (plot rows; matches the draw-plot tool). */
export function HexagonIcon({ size = 16, color = INK, strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path d="M12 3.5l7.4 4.25v8.5L12 20.5l-7.4-4.25v-8.5z" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    </svg>
  )
}

/** Small chevron pointing down (rotate -90° for collapsed). */
export function SmallChevronIcon({ size = 12, color = 'var(--ui-fg-muted)', className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path d="M7 10l5 5 5-5" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
