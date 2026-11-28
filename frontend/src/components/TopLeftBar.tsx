import { useCallback, useRef, useState } from 'react'
import { create } from 'zustand'
import { area, bbox } from '@turf/turf'
import { useApp } from '../store'
import { formatArea } from '../data/analysis'
import { projectLocation } from '../lib/project'
import { mapHandle } from '../lib/mapHandle'
import { CaretIcon, LogoIcon, PanelToggleIcon } from './icons'
import { InlineName } from './InlineName'
import { SearchButton } from './SearchBox'
import { FLOAT, MOD, Menu, Tooltip, useDismiss } from './ui'

/** Bumped by "Rename project" in the column's ⋯ menu; reset right after so a header that
 *  mounts later (card ↔ column) doesn't start editing on mount. */
const useRenameTick = create<number>(() => 0)
export function startProjectRename() {
  useRenameTick.setState(1)
  setTimeout(() => useRenameTick.setState(0), 0)
}

/** Location line + dropdown of the project's plots (one plot per project for now). */
function PlotMenu() {
  const project = useApp((s) => s.projects[s.activeTabId])
  const startDrawing = useApp((s) => s.startDrawing)
  const saved = useApp((s) => s.analysis.plotId !== null)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useDismiss(ref, open, close)
  if (!project) return null
  const { plot } = project
  const location = projectLocation(project)

  const drawAnother = () => {
    close()
    // Plots with a report stay in the left column; only an unsaved drawing is lost.
    if (plot && !saved && !window.confirm('Replace the current plot? It has no report yet and will be cleared.')) return
    startDrawing()
  }

  return (
    <div ref={ref} className="relative flex min-w-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Plots in this project: ${location}`}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1 min-w-0 -mx-1 px-1 rounded-[5px] cursor-pointer hover:bg-ui-track"
      >
        <span className="truncate text-[#6B6B6B] text-[13px]/4">{location}</span>
        <CaretIcon color="#6B6B6B" />
      </button>
      {open && (
        <Menu
          label="Plots in this project"
          className="top-full left-0 mt-2"
          items={[
            ...(plot
              ? [
                  {
                    label: `${location} · ${formatArea(area(plot))}`,
                    checked: true,
                    onSelect: () => {
                      mapHandle.current?.fitBounds(bbox(plot) as [number, number, number, number], { padding: 120, maxZoom: 19 })
                      close()
                    },
                  },
                ]
              : []),
            { label: plot ? 'Draw another plot' : 'Draw a plot', onSelect: drawAnother },
          ]}
        />
      )}
    </div>
  )
}

/**
 * Project name + location + panel toggle. The same content is the floating card (panel closed)
 * and the left column's header (panel open), at the same screen position, so the card reads as
 * turning into the column header.
 */
export function ProjectHeader({ variant }: { variant: 'card' | 'column' }) {
  const project = useApp((s) => s.projects[s.activeTabId])
  const renameProject = useApp((s) => s.renameProject)
  const leftOpen = useApp((s) => s.leftOpen)
  const toggleLeft = useApp((s) => s.toggleLeft)
  const renameTick = useRenameTick()
  if (!project) return null

  const label = leftOpen ? 'Hide panel' : 'Show panel'
  const content = (
    <>
      <LogoIcon size={20} color="var(--ui-fg-muted)" />
      <div className="flex flex-col grow min-w-0 gap-0.5">
        <div className="flex min-w-0 font-medium text-ui-fg text-[14px]/5 tracking-[-0.005em]">
          <InlineName value={project.name} onRename={(name) => renameProject(project.id, name)} editTick={renameTick} />
        </div>
        <PlotMenu />
      </div>
      {/* Search: opens the search card under this section. */}
      <div className="shrink-0 -mr-2">
        <SearchButton />
      </div>
      <div className="relative group shrink-0">
        <button
          type="button"
          aria-label={label}
          aria-expanded={leftOpen}
          onClick={toggleLeft}
          className="flex items-center justify-center size-8 rounded-lg cursor-pointer hover:bg-ui-track"
        >
          <PanelToggleIcon />
        </button>
        <Tooltip label={label} shortcut={`${MOD} \\`} side="bottom" align="end" />
      </div>
    </>
  )

  if (variant === 'column') {
    // Card is at left 12 / top 12 with 14px left padding: the header row lines up with it.
    return <div className="h-14 mt-3 flex items-center gap-3 pl-[26px] pr-3 shrink-0">{content}</div>
  }
  return (
    <div
      className={`[font-synthesis:none] fixed z-30 left-3 top-3 h-14 min-w-[300px] max-w-[420px] flex items-center gap-3 pl-3.5 pr-3 rounded-[13px] antialiased ${FLOAT}`}
    >
      {content}
    </div>
  )
}

/** Floating project card; shown only while the left panel is closed. */
export function TopLeftBar() {
  return <ProjectHeader variant="card" />
}
