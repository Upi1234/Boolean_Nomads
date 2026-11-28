import { useCallback, useRef, useState, type ReactNode } from 'react'
import { onActivate, useApp, type SavedPlot } from '../store'
import { VERDICT_CHIP, formatArea } from '../data/analysis'
import { LEFT_PANEL_W, PANEL_EASE, PANEL_MS, mapHandle } from '../lib/mapHandle'
import { ChevronRightIcon, CloseIcon, DrawPlotIcon, MoreIcon, PlotIcon, PlusIcon, RefreshIcon, SearchIcon, SpinnerIcon } from './icons'
import { InlineName } from './InlineName'
import { ProjectHeader, startProjectRename } from './TopLeftBar'
import { ReportsView } from './analysis/ReportsView'
import { ACTIVE_TILE, Menu, Tooltip, useDismiss, type MenuItem } from './ui'

export { LEFT_PANEL_W }

/* ---------- Small pieces ---------- */

/** 32×32 icon button with a tooltip (header actions). */
function IconButton({ label, onClick, children, pressed }: { label: string; onClick: () => void; children: ReactNode; pressed?: boolean }) {
  return (
    <div className="relative group shrink-0">
      <button
        type="button"
        aria-label={label}
        aria-pressed={pressed}
        onClick={onClick}
        className={`flex items-center justify-center size-8 rounded-lg cursor-pointer ${pressed ? ACTIVE_TILE : 'hover:bg-ui-track'}`}
      >
        {children}
      </button>
      <Tooltip label={label} side="bottom" align="end" />
    </div>
  )
}

/** ⋯ button that opens a small menu under it. */
function MoreMenu({ label, items, size = 32 }: { label: string; items: MenuItem[]; size?: 24 | 32 }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useDismiss(ref, open, close)
  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation()
          setOpen((o) => !o)
        }}
        className={`flex items-center justify-center rounded-lg cursor-pointer hover:bg-ui-track ${size === 32 ? 'size-8' : 'size-6'}`}
      >
        <MoreIcon size={size === 32 ? 20 : 16} color="var(--ui-icon)" />
      </button>
      {open && (
        <Menu
          label={label}
          className="top-full right-0 mt-1"
          items={items.map((it) => ({
            ...it,
            onSelect: () => {
              close()
              it.onSelect()
            },
          }))}
        />
      )}
    </div>
  )
}

/* ---------- Header ---------- */

function ContentsHeader({ searching, onToggleSearch }: { searching: boolean; onToggleSearch: () => void }) {
  const hasReports = useApp((s) => s.reports.length > 0)
  const hasPlots = useApp((s) => s.plots.length > 0)
  const generating = useApp((s) => s.analysis.stage === 'generating')
  const { rerunLastReport, startDrawing } = useApp.getState()

  const more: MenuItem[] = [
    { label: 'Rename project', onSelect: startProjectRename },
    // Mock, like the report's Export: no export backend yet; prints the page.
    ...(hasReports ? [{ label: 'Export all reports', onSelect: () => window.print() }] : []),
  ]

  return (
    <div className="flex items-center h-12 pl-4 pr-2 gap-0.5 shrink-0 border-b border-b-ui-border">
      <h2 className="grow min-w-0 truncate font-medium text-ui-fg text-[15px]/5">Map contents</h2>
      {hasReports && !generating && (
        <IconButton label="Re-run last report" onClick={rerunLastReport}>
          <RefreshIcon color="var(--ui-icon)" />
        </IconButton>
      )}
      {hasPlots && (
        <IconButton label={searching ? 'Close search' : 'Search plots'} onClick={onToggleSearch} pressed={searching}>
          <SearchIcon size={20} color="var(--ui-icon)" />
        </IconButton>
      )}
      <IconButton label="New plot" onClick={startDrawing}>
        <PlusIcon size={20} color="var(--ui-icon)" />
      </IconButton>
      <MoreMenu label="More" items={more} />
    </div>
  )
}

/* ---------- Reports row ---------- */

function ReportsRow() {
  const reports = useApp((s) => s.reports)
  const generating = useApp((s) => s.analysis.stage === 'generating')
  const resolved = useApp((s) => s.analysis.resolved)
  const total = useApp((s) => s.analysis.queue.length)
  const openReport = useApp((s) => s.openReport)
  const n = reports.length
  // With a single report, "See all" goes straight to it.
  const open = () => openReport(n === 1 ? reports[0].id : null)

  return (
    <div className="relative shrink-0 border-b border-b-ui-border">
      <button type="button" onClick={open} className="flex items-center w-full h-14 pl-4 pr-3 gap-3 text-left cursor-pointer hover:bg-ui-track">
        <span className="flex items-center justify-center size-8 rounded-lg shrink-0 bg-ui-surface-raised shadow-ui-active">
          <DrawPlotIcon size={20} color="var(--ui-icon)" />
        </span>
        <span className="flex flex-col grow min-w-0">
          <span className="font-medium text-ui-fg text-[13px]/4.5">Reports</span>
          <span className="flex items-center gap-1.5 text-ui-fg-muted text-[11px]/3.5" aria-live="polite">
            {generating ? (
              <>
                <SpinnerIcon size={11} />
                Generating…
              </>
            ) : n > 0 ? (
              `See all · ${n}`
            ) : (
              'See all'
            )}
          </span>
        </span>
        <ChevronRightIcon size={18} color="var(--ui-fg-muted)" />
      </button>
      {generating && (
        <div
          role="progressbar"
          aria-label="Report progress"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={resolved}
          className="absolute inset-x-0 -bottom-px h-0.5 bg-ui-track"
        >
          <div className="h-full bg-ui-fg transition-[width] duration-500 ease-out" style={{ width: `${total ? Math.round((resolved / total) * 100) : 0}%` }} />
        </div>
      )}
    </div>
  )
}

/* ---------- Plot list ---------- */

function PlotRow({ plot }: { plot: SavedPlot }) {
  const selected = useApp((s) => s.selectedPlot === plot.id)
  const { selectSavedPlot, zoomToPlot, renamePlot, deletePlot } = useApp.getState()
  const [renameTick, setRenameTick] = useState(0)
  const chip = VERDICT_CHIP[plot.verdict ?? 'none']

  return (
    <div className={`group/row relative flex items-center h-12 rounded-lg ${selected ? ACTIVE_TILE : 'hover:bg-ui-track'}`}>
      {/* A div, not a <button>: the name turns into a text field when renaming. */}
      <div
        role="button"
        tabIndex={0}
        aria-current={selected}
        onClick={() => selectSavedPlot(plot.id)}
        onKeyDown={onActivate(() => selectSavedPlot(plot.id))}
        className="flex items-center grow min-w-0 h-full pl-2 pr-8 gap-2.5 text-left cursor-pointer"
      >
        <PlotIcon size={18} color="var(--ui-icon)" />
        <span className="flex flex-col grow min-w-0">
          <span className={`flex min-w-0 text-ui-fg text-[13px]/4.5 ${selected ? 'font-medium' : ''}`}>
            <InlineName value={plot.name} onRename={(name) => renamePlot(plot.id, name)} editOnDoubleClick={false} editTick={renameTick} />
          </span>
          <span className="text-ui-fg-muted text-[11px]/3.5">{formatArea(plot.area)}</span>
        </span>
        <span role="img" title={chip.label} aria-label={chip.label} className="size-2 rounded-full shrink-0" style={{ backgroundColor: chip.dot }} />
      </div>
      <div className="absolute right-1 top-1/2 -translate-y-1/2">
        <MoreMenu
          label={`${plot.name} options`}
          size={24}
          items={[
            { label: 'Rename', onSelect: () => setRenameTick((t) => t + 1) },
            { label: 'Zoom to', onSelect: () => zoomToPlot(plot.id) },
            {
              label: 'Delete',
              onSelect: () => {
                if (window.confirm(`Delete ${plot.name} and its reports?`)) deletePlot(plot.id)
              },
            },
          ]}
        />
      </div>
    </div>
  )
}

function PlotList({ query }: { query: string }) {
  const plots = useApp((s) => s.plots)
  const q = query.trim().toLowerCase()
  const shown = q ? plots.filter((p) => p.name.toLowerCase().includes(q)) : plots
  if (!plots.length) return null
  return (
    <div className="flex flex-col py-2 px-2">
      <div className="h-7 flex items-center px-2 font-[550] text-ui-fg-muted text-[11px]/3.5">Plots</div>
      {shown.map((p) => (
        <PlotRow key={p.id} plot={p} />
      ))}
      {shown.length === 0 && <div className="py-4 px-2 text-ui-fg-muted text-[12px]/4">No plots match “{query.trim()}”.</div>}
    </div>
  )
}

/* ---------- Empty state ---------- */

/** House on a plot outline with a dashed map pin above it (greys only). */
function EmptyIllustration() {
  return (
    <svg width="140" height="112" viewBox="0 0 140 112" fill="none" aria-hidden="true">
      {/* Plot outline, in perspective */}
      <path d="M18 80 L70 62 L124 78 L72 100 Z" fill="#EAEAEA" stroke="#C4C4C4" strokeWidth="1.5" strokeLinejoin="round" />
      {/* House */}
      <path d="M56 84 V68 L70 58 L84 68 V84" fill="#FFFFFF" stroke="#8C8C8C" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M52 71 L70 56 L88 71" stroke="#8C8C8C" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M66 84 V75 H74 V84" stroke="#8C8C8C" strokeWidth="1.5" strokeLinejoin="round" />
      {/* Dashed map pin above */}
      <path
        d="M70 44 C70 44 58 31 58 22 A12 12 0 0 1 82 22 C82 31 70 44 70 44 Z"
        stroke="#A8A8A8"
        strokeWidth="1.5"
        strokeDasharray="3 3"
        strokeLinejoin="round"
      />
      <circle cx="70" cy="22" r="4" stroke="#A8A8A8" strokeWidth="1.5" />
      <path d="M70 47 V52" stroke="#C4C4C4" strokeWidth="1.5" strokeDasharray="2 3" strokeLinecap="round" />
    </svg>
  )
}

function EmptyState() {
  const startDrawing = useApp((s) => s.startDrawing)
  return (
    <div className="flex flex-col items-center justify-center grow px-8 pb-16 gap-3 text-center">
      <EmptyIllustration />
      <div className="flex flex-col gap-1">
        <p className="text-ui-fg-muted text-[14px]/5">No reports yet</p>
        <p className="text-ui-fg-muted text-[12px]/4">Draw a plot with the hexagon tool to generate your first report.</p>
      </div>
      <button
        type="button"
        onClick={startDrawing}
        className="h-8 flex items-center gap-1.5 px-3 rounded-lg bg-ui-surface-raised shadow-ui-active font-medium text-ui-fg text-xs/4 cursor-pointer hover:bg-white"
      >
        <DrawPlotIcon size={16} color="var(--ui-icon)" />
        Draw plot
      </button>
    </div>
  )
}

/* ---------- View A · Map contents ---------- */

function ContentsView() {
  const empty = useApp((s) => s.plots.length === 0 && s.reports.length === 0)
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const toggleSearch = () => {
    setSearching((v) => !v)
    setQuery('')
  }

  return (
    <>
      <ContentsHeader searching={searching} onToggleSearch={toggleSearch} />
      {empty ? (
        <EmptyState />
      ) : (
        <div className="min-h-0 grow overflow-y-auto">
          <ReportsRow />
          {searching && (
            <div className="flex items-center gap-2 mx-3 mt-3 h-8 px-2.5 rounded-lg bg-ui-surface-raised shadow-ui-active">
              <SearchIcon size={14} color="var(--ui-fg-muted)" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault()
                    e.stopPropagation()
                    toggleSearch()
                  }
                }}
                placeholder="Filter plots"
                aria-label="Filter plots"
                className="grow min-w-0 bg-transparent outline-none text-ui-fg text-xs/4 placeholder:text-ui-fg-muted"
              />
              {query && (
                <button type="button" aria-label="Clear filter" onClick={() => setQuery('')} className="flex p-1 -m-1 rounded cursor-pointer hover:bg-ui-track">
                  <CloseIcon size={10} color="var(--ui-fg-muted)" />
                </button>
              )}
            </div>
          )}
          <PlotList query={query} />
        </div>
      )}
    </>
  )
}

/* ---------- Left column ---------- */

/**
 * The one left column (like Google Earth's "Map contents"): project header, then either the
 * plot list or the reports. Always mounted; slides with a transform only (fixed 300px content,
 * so nothing reflows), and is inert while closed. The map's padding eases with the same timing
 * (MapView), so the map does not jump.
 */
export function LeftPanel({ open }: { open: boolean }) {
  const view = useApp((s) => s.leftView)
  return (
    <aside
      aria-label="Map contents"
      aria-hidden={!open}
      inert={!open}
      className="[font-synthesis:none] fixed z-40 inset-y-0 left-0 overflow-hidden bg-ui-surface border-r border-r-ui-border antialiased text-xs/4 will-change-transform motion-reduce:transition-none!"
      style={{
        width: LEFT_PANEL_W,
        transform: open ? 'translateX(0)' : 'translateX(-100%)',
        transition: `transform ${PANEL_MS}ms ${PANEL_EASE}`,
      }}
      onTransitionEnd={(e) => {
        // The map never changes size while sliding; one re-measure once it has settled.
        if (e.target === e.currentTarget && e.propertyName === 'transform') mapHandle.current?.resize()
      }}
    >
      <div className="flex flex-col h-full" style={{ width: LEFT_PANEL_W }}>
        <div className="border-b border-b-ui-border pb-3 shrink-0">
          <ProjectHeader variant="column" />
        </div>
        {view === 'reports' ? <ReportsView /> : <ContentsView />}
      </div>
    </aside>
  )
}
