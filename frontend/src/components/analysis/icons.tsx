import type { ReactNode } from 'react'
import type { CharacteristicId } from '../../data/analysis'

/* SVG icons copied from the Paper file "Smart valley · Analysis flow". */

interface P {
  size?: number
  color?: string
  strokeWidth?: number
}

const Svg = ({ size, children }: { size: number; children: ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" className="inline-block shrink-0" aria-hidden>
    {children}
  </svg>
)

/** Characteristic glyphs (configure cards, report cards, detail header). */
export function CharIcon({ id, size = 20, color = '#1A1A1A', strokeWidth = 1.6 }: P & { id: CharacteristicId }) {
  const s = { fill: 'none', stroke: color, strokeWidth }
  const paths: Record<CharacteristicId, ReactNode> = {
    terrain: <path d="M2 19l6-9 4 5 3-4 7 8z" {...s} strokeLinejoin="round" />,
    elevation: <path d="M3 20h18M6 16l4-9 3 5 2-3 3 7" {...s} strokeLinejoin="round" />,
    flood: <path d="M3 14c3 0 3-2 6-2s3 2 6 2 3-2 6-2M3 19c3 0 3-2 6-2s3 2 6 2 3-2 6-2M12 3l3.5 5h-7z" {...s} strokeLinejoin="round" />,
    electricity: <path d="M13 2L5 13h6l-1 9 8-11h-6z" {...s} strokeLinejoin="round" />,
    water: <path d="M12 3s6 6.5 6 11a6 6 0 01-12 0c0-4.5 6-11 6-11z" {...s} strokeLinejoin="round" />,
    road: <path d="M8 3L5 21M16 3l3 18M12 5v2M12 11v2M12 17v2" {...s} strokeLinecap="round" />,
    land: (
      <>
        <rect x="3.5" y="3.5" width="17" height="17" rx="2" {...s} />
        <path d="M3.5 12h17M12 3.5v17" {...s} />
      </>
    ),
    protected: <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" {...s} strokeLinejoin="round" />,
  }
  return <Svg size={size}>{paths[id]}</Svg>
}

export const PlotOutlineIcon = ({ size = 18 }: P) => (
  <Svg size={size}>
    <path d="M5 7l9-3 6 8-5 8-10-3z" fill="none" stroke="#1A1A1A" strokeWidth="1.6" strokeLinejoin="round" />
  </Svg>
)

export const CloseIcon = ({ size = 16 }: P) => (
  <Svg size={size}>
    <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="#3D3D3D" strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
)

export const TickIcon = ({ size = 14, color = '#1A1A1A', strokeWidth = 2 }: P) => (
  <Svg size={size}>
    <path d="M5 12l5 5 9-10" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
)

export const ScanIcon = ({ size = 18 }: P) => (
  <Svg size={size}>
    <path d="M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3" fill="none" stroke="#1A1A1A" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M12 7.5l1.2 3.3 3.3 1.2-3.3 1.2L12 16.5l-1.2-3.3L7.5 12l3.3-1.2z" fill="none" stroke="#1A1A1A" strokeWidth="1.5" strokeLinejoin="round" />
  </Svg>
)

export const HelpCircleIcon = ({ size = 16 }: P) => (
  <Svg size={size}>
    <circle cx="12" cy="12" r="8.5" fill="none" stroke="#3D3D3D" strokeWidth="1.6" />
    <path d="M9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1.1-1.5 2.2M12 16.8v.2" fill="none" stroke="#3D3D3D" strokeWidth="1.6" strokeLinecap="round" />
  </Svg>
)

export const RefreshIcon = ({ size = 16 }: P) => (
  <Svg size={size}>
    <path d="M20 12a8 8 0 11-2.3-5.7M20 4v4h-4" fill="none" stroke="#3D3D3D" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
)

export const SparkleIcon = ({ size = 14 }: P) => (
  <Svg size={size}>
    <path d="M12 4l1.8 5 5 1.8-5 1.8L12 17.6l-1.8-5-5-1.8 5-1.8z" fill="none" stroke="#FFFFFF" strokeWidth="1.6" strokeLinejoin="round" />
  </Svg>
)

export const BackIcon = ({ size = 16 }: P) => (
  <Svg size={size}>
    <path d="M15 6l-6 6 6 6" fill="none" stroke="#3D3D3D" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
)

export const SidebarIcon = ({ size = 18 }: P) => (
  <Svg size={size}>
    <rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="#3D3D3D" strokeWidth="1.5" />
    <path d="M9 5v14" fill="none" stroke="#3D3D3D" strokeWidth="1.5" />
  </Svg>
)

export const SmallCaretIcon = ({ size = 12 }: P) => (
  <Svg size={size}>
    <path d="M7 10l5 5 5-5" fill="none" stroke="#3D3D3D" strokeWidth="2" strokeLinecap="round" />
  </Svg>
)

export const StarIcon = ({ size = 13, color = '#8C8C8C', filled = false }: P & { filled?: boolean }) => (
  <Svg size={size}>
    <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" fill={filled ? color : 'none'} stroke={color} strokeWidth="1.6" strokeLinejoin="round" />
  </Svg>
)

export const InfoIcon = ({ size = 13 }: P) => (
  <Svg size={size}>
    <circle cx="12" cy="12" r="8.5" fill="none" stroke="#8C8C8C" strokeWidth="1.6" />
    <path d="M12 11v5M12 8v.2" fill="none" stroke="#8C8C8C" strokeWidth="1.8" strokeLinecap="round" />
  </Svg>
)

export const BubbleIcon = ({ size = 14 }: P) => (
  <Svg size={size}>
    <path d="M12 4c4.7 0 8.5 3.4 8.5 7.6S16.7 19.2 12 19.2c-1 0-2-.15-2.9-.45L4 20.5l1.5-4A7.3 7.3 0 013.5 11.6C3.5 7.4 7.3 4 12 4z" fill="none" stroke="#FFFFFF" strokeWidth="1.6" strokeLinejoin="round" />
  </Svg>
)
