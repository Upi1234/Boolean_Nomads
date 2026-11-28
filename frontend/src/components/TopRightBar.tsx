import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../store'
import { plotById } from '../data/plots'
import { mapHandle, START_ZOOM } from '../lib/mapHandle'
import { ChevronDownIcon } from './icons'
import { FLOAT, Menu, useDismiss } from './ui'

export function TopRightBar() {
  const zoom = useApp((s) => s.mapZoom)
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
  const bounds = plotById(useApp.getState().selectedPlot)?.bounds

  // Map scale relative to the opening view: 100% at START_ZOOM, halves per zoom level out.
  const percent = Math.round(2 ** (zoom - START_ZOOM) * 100)

  return (
    <div
      className={`[font-synthesis:none] fixed z-30 right-3 top-3 h-12 flex items-center pr-2 pl-3 rounded-[13px] gap-3 antialiased text-xs/4 ${FLOAT}`}
    >
      <div className="flex items-center gap-0.5" aria-label="People on this plot">
        <div className="flex items-center justify-center rounded-full shrink-0 bg-ui-track size-6 font-semibold text-ui-fg text-[10px]/3">
          H
        </div>
        <div className="flex items-center justify-center rounded-full shrink-0 bg-[#E2F3E9] size-6 font-semibold text-[#2E9E5B] text-[10px]/3">
          M
        </div>
        <ChevronDownIcon size={16} />
      </div>

      <div ref={zoomRef} className="relative">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={zoomOpen}
          aria-label="Zoom"
          onClick={() => setZoomOpen((o) => !o)}
          className="flex items-center px-1 gap-0.5 rounded-[5px] cursor-pointer hover:bg-ui-track"
        >
          <span className="font-[450] text-ui-fg text-[11px]/3.5 tabular-nums">{percent}%</span>
          <ChevronDownIcon />
        </button>
        {zoomOpen && (
          <Menu
            label="Zoom"
            className="top-full right-0 mt-3"
            items={[
              { label: 'Zoom in', shortcut: '+', onSelect: run(() => mapHandle.current?.zoomIn()) },
              { label: 'Zoom out', shortcut: '−', onSelect: run(() => mapHandle.current?.zoomOut()) },
              ...(bounds
                ? [{ label: 'Zoom to plot', onSelect: run(() => mapHandle.current?.fitBounds(bounds, { padding: 120 })) }]
                : []),
              { label: 'Reset north', onSelect: run(() => mapHandle.current?.easeTo({ bearing: 0, duration: 400 })) },
            ]}
          />
        )}
      </div>

      <button
        type="button"
        onClick={share}
        aria-live="polite"
        className="h-8 flex items-center px-3 rounded-[5px] bg-ui-fg font-medium text-white text-[11px]/3.5 cursor-pointer hover:bg-[#333333]"
      >
        {copied ? 'Copied' : 'Share'}
      </button>
    </div>
  )
}
