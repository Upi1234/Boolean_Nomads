import { useCallback, useEffect, useRef, useState } from 'react'
import { bbox } from '@turf/turf'
import { ME, useApp } from '../store'
import { plotById } from '../data/plots'
import { mapHandle, START_ZOOM } from '../lib/mapHandle'
import { CATALONIA_BBOX } from '../lib/regions'
import { PEOPLE } from './Avatar'
import { CaretIcon } from './icons'
import { FLOAT, Menu, useDismiss } from './ui'

type BBox = [number, number, number, number]

/** Current user's avatar colour in the share card. */
const ME_COLOR = '#7B57C8'

export function TopRightBar() {
  const zoom = useApp((s) => s.mapZoom)
  const projectPlot = useApp((s) => s.projects[s.activeTabId]?.plot ?? null)
  const [zoomOpen, setZoomOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const zoomRef = useRef<HTMLDivElement>(null)
  const closeZoom = useCallback(() => setZoomOpen(false), [])
  useDismiss(zoomRef, zoomOpen, closeZoom)

  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(t)
  }, [copied])

  // Copies the project's link (#/project/:id).
  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
    } catch {
      /* clipboard unavailable (e.g. insecure context) */
    }
  }

  const run = (fn: () => void) => () => {
    fn()
    closeZoom()
  }
  // The project's own plot, else the demo plot selected in the left panel.
  const plotBounds = projectPlot ? (bbox(projectPlot) as BBox) : plotById(useApp.getState().selectedPlot)?.bounds

  // Map scale relative to the opening view: 100% at START_ZOOM, halves per zoom level out.
  // Below 1% (regional views) keep one significant digit rather than showing "0%".
  const scale = 2 ** (zoom - START_ZOOM) * 100
  const percent = scale >= 1 ? Math.round(scale) : Number(scale.toPrecision(1))

  return (
    <div
      className={`[font-synthesis:none] fixed z-30 right-3 top-3 h-12 flex items-center gap-3.5 pr-2 pl-2.5 rounded-[13px] antialiased ${FLOAT}`}
    >
      <div
        title={ME.name}
        aria-label={`Signed in as ${ME.name}`}
        className="flex items-center justify-center size-7 rounded-full shrink-0 font-medium text-white text-[13px]/4"
        style={{ backgroundColor: ME_COLOR }}
      >
        {PEOPLE.a.initial}
      </div>

      <div ref={zoomRef} className="relative">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={zoomOpen}
          aria-label={`Zoom ${percent}%`}
          onClick={() => setZoomOpen((o) => !o)}
          className="flex items-center gap-1 -mx-1 px-1 h-7 rounded-[5px] cursor-pointer hover:bg-ui-track"
        >
          <span className="text-[#6B6B6B] text-[14px]/5 tabular-nums">{percent}%</span>
          <CaretIcon color="#6B6B6B" />
        </button>
        {zoomOpen && (
          <Menu
            label="Zoom"
            className="top-full right-0 mt-3"
            items={[
              { label: 'Zoom in', shortcut: '+', onSelect: run(() => mapHandle.current?.zoomIn()) },
              { label: 'Zoom out', shortcut: '−', onSelect: run(() => mapHandle.current?.zoomOut()) },
              ...(plotBounds
                ? [{ label: 'Zoom to plot', onSelect: run(() => mapHandle.current?.fitBounds(plotBounds, { padding: 120, maxZoom: 19 })) }]
                : []),
              { label: 'Zoom to Catalonia', onSelect: run(() => mapHandle.current?.fitBounds(CATALONIA_BBOX, { padding: 40 })) },
            ]}
          />
        )}
      </div>

      <button
        type="button"
        onClick={share}
        aria-live="polite"
        className="h-[34px] flex items-center px-3.5 rounded-lg bg-white font-medium text-ui-fg text-[14px]/5 cursor-pointer hover:bg-[#FAFAFA] [box-shadow:0_0_0_0.5px_rgba(0,0,0,0.10),0_1px_2px_rgba(0,0,0,0.06)]"
      >
        {copied ? 'Copied' : 'Share'}
      </button>
    </div>
  )
}
