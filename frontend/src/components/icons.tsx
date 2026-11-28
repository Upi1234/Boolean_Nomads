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

export function ChevronRightIcon({ size = 10, color = 'var(--ui-fg-muted)', className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path d="M9 6l6 6-6 6" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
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

export function AttachIcon({ size = 22, color = INK, strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path
        d="M20 11.5l-7.8 7.8a5 5 0 01-7.1-7.1l8-8a3.3 3.3 0 014.7 4.7l-7.9 7.9a1.6 1.6 0 01-2.3-2.3L15 7.2"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function AnalyseIcon({ size = 22, color = INK, strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path
        d="M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <path d="M12 7.5l1.2 3.3 3.3 1.2-3.3 1.2L12 16.5l-1.2-3.3L7.5 12l3.3-1.2z" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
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

export function CubeIcon({ size = 20, color = 'var(--ui-fg-muted)', strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
      <path d="M4 7.5l8 4.5 8-4.5M12 12v9" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    </svg>
  )
}

/* ---------- Icon rail ---------- */

/** Plot polygon (rail "Plots" and the "Plot outline" layer). */
export function PlotIcon({ size = 20, color = INK, strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path d="M5 7l9-3 6 8-5 8-10-3z" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    </svg>
  )
}

export function ReportIcon({ size = 20, color = INK, strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <rect x="5" y="4" width="14" height="17" rx="2" fill="none" stroke={color} strokeWidth={strokeWidth} />
      <path d="M9 4.5h6M8.5 11l2 2 4-4M8.5 17h7" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function LayersIcon({ size = 20, color = INK, strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path d="M12 4l8.5 4.5L12 13 3.5 8.5z" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
      <path d="M3.5 12.5L12 17l8.5-4.5M3.5 16.5L12 21l8.5-4.5" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    </svg>
  )
}

export function SettingsIcon({ size = 20, color = INK, strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <circle cx="12" cy="12" r="3" fill="none" stroke={color} strokeWidth={strokeWidth} />
      <path
        d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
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

export function EyeIcon({ size = 14, color = 'var(--ui-icon)', strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" fill="none" stroke={color} strokeWidth={strokeWidth} />
      <circle cx="12" cy="12" r="2.5" fill="none" stroke={color} strokeWidth={strokeWidth} />
    </svg>
  )
}

export function EyeOffIcon({ size = 14, color = 'var(--ui-fg-muted)', strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path
        d="M3 3l18 18M10.6 6c.45-.06.92-.1 1.4-.1 6 0 9.5 6.1 9.5 6.1a17 17 0 01-2.9 3.5M6.6 6.9C4 8.6 2.5 12 2.5 12S6 18.5 12 18.5c1.7 0 3.2-.5 4.5-1.2"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    </svg>
  )
}

export function FloodIcon({ size = 16, color = '#3A7BD5', strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path
        d="M3 15c3 0 3-2 6-2s3 2 6 2 3-2 6-2M3 19c3 0 3-2 6-2s3 2 6 2 3-2 6-2M12 3l4 6H8z"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function ShieldIcon({ size = 16, color = '#2E9E5B', strokeWidth = SW, className }: IconProps) {
  return (
    <svg {...svg(size, className)}>
      <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinejoin="round" />
    </svg>
  )
}

/** Slope legend swatch (3 stacked bands). */
export function SlopeSwatch() {
  return (
    <div className="flex flex-col rounded-[3px] overflow-clip min-w-0 shrink-0 size-4" aria-hidden>
      <div className="grow basis-0 bg-[#D96B6B]" />
      <div className="grow basis-0 bg-[#EBA55E]" />
      <div className="grow basis-0 bg-[#7CC49A]" />
    </div>
  )
}
