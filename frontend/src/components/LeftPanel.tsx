import { useCallback, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { byNewest, onActivate, reportLevel, useApp, type Report, type SavedPlot } from '../store'
import { VERDICT_CHIP, charById, formatArea, formatDrawnArea, orderResults } from '../data/analysis'
import { reportTitle, statusStyleOf } from '../data/reportData'
import { loadAuthor, projectLocation, rememberAuthor } from '../lib/project'
import { LEFT_PANEL_W, PANEL_EASE, PANEL_MS, mapHandle } from '../lib/mapHandle'
import { DocIcon, HexagonIcon, MoreIcon, SmallChevronIcon, SpinnerIcon } from './icons'
import { InlineName } from './InlineName'
import { ProjectHeader } from './TopLeftBar'
import { downloadReportPdf } from './report/actions'
import { ACTIVE_TILE, Menu, useDismiss, type MenuItem } from './ui'

export { LEFT_PANEL_W }

/* ---------- Row menu (right-click or ⋯) ---------- */

type MenuAt = { x: number; y: number } | null

/** Menu at a screen point, portalled to <body> (the column is transformed, so `fixed` inside
 *  it would be relative to the column). */
function RowMenu({ at, label, items, onClose }: { at: MenuAt; label: string; items: MenuItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(ref, at !== null, onClose)
  if (!at) return null
  const x = Math.min(at.x, window.innerWidth - 196)
  const y = Math.min(at.y, window.innerHeight - (items.length * 32 + 16))
  return createPortal(
    <div ref={ref} className="[font-synthesis:none] fixed z-[80] antialiased" style={{ left: x, top: y }}>
      <Menu
        label={label}
        className="top-0 left-0"
        items={items.map((it) => ({
          ...it,
          onSelect: () => {
            onClose()
            it.onSelect()
          },
        }))}
      />
    </div>,
    document.body,
  )
}

function useRowMenu() {
  const [at, setAt] = useState<MenuAt>(null)
  const close = useCallback(() => setAt(null), [])
  const onContextMenu = (e: MouseEvent) => {
    e.preventDefault()
    setAt({ x: e.clientX, y: e.clientY })
  }
  const openFrom = (e: MouseEvent<HTMLElement>) => {
    e.stopPropagation()
    const r = e.currentTarget.getBoundingClientRect()
    setAt((cur) => (cur ? null : { x: r.left, y: r.bottom + 4 }))
  }
  return { at, close, onContextMenu, openFrom }
}

/** ⋯ shown on row hover / focus, in place of the row's right-hand detail. */
function MoreButton({ label, onClick }: { label: string; onClick: (e: MouseEvent<HTMLElement>) => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-haspopup="menu"
      onClick={onClick}
      className="hidden group-hover/row:flex group-focus-within/row:flex items-center justify-center size-6 rounded-md shrink-0 cursor-pointer hover:bg-black/5"
    >
      <MoreIcon size={16} color="var(--ui-icon)" />
    </button>
  )
}

const ROW = 'group/row relative flex items-center h-8 rounded-md'
const rowState = (selected: boolean) => (selected ? ACTIVE_TILE : 'hover:bg-ui-track')

/** "just now" / "4 min ago" / "3 h ago" / "12 Nov". */
function ago(t: number) {
  const m = Math.floor((Date.now() - t) / 60_000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  if (m < 24 * 60) return `${Math.floor(m / 60)} h ago`
  return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

/* ---------- Collapsible section ---------- */

function Section({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(true)
  return (
    <section aria-label={title} className="flex flex-col px-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center h-8 pl-1 pr-2 gap-1.5 rounded-md text-left cursor-pointer hover:bg-ui-track"
      >
        <SmallChevronIcon size={12} className={`transition-transform duration-150 ${open ? '' : '-rotate-90'}`} />
        <span className="font-medium text-ui-fg text-[13px]/4">{title}</span>
      </button>
      {open && <div className="flex flex-col">{children}</div>}
    </section>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="py-3 px-3 text-center text-ui-fg-muted text-[13px]/5">{children}</p>
}

/* ---------- Reports ---------- */

function ReportRow({ report }: { report: Report }) {
  const selected = useApp((s) => s.selectedReportId === report.id)
  const { openReport, deleteReport } = useApp.getState()
  const menu = useRowMenu()
  const generating = report.status === 'generating'
  const chip = report.error && !report.verdict ? { ...VERDICT_CHIP.none, label: report.error } : VERDICT_CHIP[reportLevel(report) ?? 'none']
  const title = reportTitle(report)
  const edited = report.editedAt ? `Edited ${ago(report.editedAt)}` : null

  const items: MenuItem[] = [
    { label: 'Open', onSelect: () => openReport(report.id) },
    { label: 'Download PDF', onSelect: () => void downloadReportPdf(report.id) },
    { label: 'Edit', onSelect: () => openReport(report.id, 'edit') },
    {
      label: 'Delete report',
      onSelect: () => {
        if (window.confirm(`Delete the report for ${report.plotName}?`)) deleteReport(report.id)
      },
    },
  ]

  return (
    <>
    <div className={`${ROW} ${rowState(selected)}`} onContextMenu={generating ? undefined : menu.onContextMenu}>
      <button
        type="button"
        disabled={generating}
        aria-current={selected}
        onClick={() => openReport(report.id)}
        title={edited ? `${title} · ${edited}` : title}
        className="flex items-center grow min-w-0 h-full pl-5 pr-2 gap-2 text-left cursor-pointer disabled:cursor-default"
      >
        <DocIcon size={16} />
        <span className={`truncate text-ui-fg text-[13px]/4 ${selected ? 'font-medium' : ''}`}>{title}</span>
      </button>
      <div className="flex items-center gap-1.5 pr-1.5 shrink-0" aria-live="polite">
        {generating ? (
          <span className="flex items-center gap-1.5 pr-1 text-ui-fg-muted text-[12px]/4">
            <SpinnerIcon size={12} />
            Generating…
          </span>
        ) : (
          <>
            {edited && <span className="hidden group-hover/row:inline text-ui-fg-muted text-[11px]/3.5 whitespace-nowrap">{edited}</span>}
            <span
              role="img"
              title={chip.label}
              aria-label={chip.label}
              className="size-2 mx-2 rounded-full shrink-0 group-hover/row:hidden group-focus-within/row:hidden"
              style={{ backgroundColor: chip.dot }}
            />
            <MoreButton label={`${title} options`} onClick={menu.openFrom} />
          </>
        )}
      </div>
      <RowMenu at={menu.at} label={`${title} options`} items={items} onClose={menu.close} />
    </div>
    {selected && !generating && <ResultCards report={report} />}
    </>
  )
}

/** The selected report's results: click one for its detail panel and map layer. */
function ResultCards({ report }: { report: Report }) {
  const active = useApp((s) => (s.analysis.reportId === report.id ? s.analysis.selectedResultId : null))
  const { showResult } = useApp.getState()
  const results = report.results ?? {}
  const ids = orderResults(report.queue, true, results)
  return (
    <div className="flex flex-col pl-5 pb-1.5">
      {report.rerunError && (
        // The latest re-run failed: these are the earlier results, kept.
        <p role="status" className="mx-2 my-1 py-1.5 px-2 rounded-md bg-[#FDF1CF] text-[#7A5600] text-[11px]/3.5">
          Re-run failed: {report.rerunError} The results below are from the earlier run.
        </p>
      )}
      {report.error && (
        // Locatan did not answer (part of) the run: "No data" below means "try again".
        <p role="status" className="mx-2 my-1 py-1.5 px-2 rounded-md bg-[#FDF1CF] text-[#7A5600] text-[11px]/3.5">
          {report.error}
        </p>
      )}
      <ul className="flex flex-col" aria-label={`Results of ${reportTitle(report)}`}>
      {ids.map((id) => {
        const r = results[id]
        const st = statusStyleOf(id, r)
        const on = active === id
        return (
          <li key={id} className="flex flex-col">
          <button
            type="button"
            aria-current={on}
            onClick={() => showResult(report.id, id)}
            title={r ? `${charById(id).title}: ${r.summary}` : `${charById(id).title}: no data`}
            className={`flex items-start py-1.5 pl-3 pr-2 gap-2 rounded-md text-left cursor-pointer ${on ? ACTIVE_TILE : 'hover:bg-ui-track'}`}
          >
            <span className="size-2 mt-1 rounded-full shrink-0" style={{ backgroundColor: st.dot }} aria-label={st.label} role="img" />
            <span className="flex flex-col min-w-0">
              <span className={`text-ui-fg text-[12px]/4 ${on ? 'font-medium' : ''}`}>{charById(id).title}</span>
              <span className="truncate text-ui-fg-muted text-[11px]/3.5">{r ? r.summary : 'No data'}</span>
            </span>
          </button>
          </li>
        )
      })}
      </ul>
      {Object.keys(results).length > 0 && (
        <p className="px-3 pt-1 text-ui-fg-muted text-[11px]/3.5">Click the plot on the map to see every result on it at once.</p>
      )}
    </div>
  )
}

function ReportsList() {
  const reports = useApp((s) => s.reports)
  // One row per plot: while a plot is re-running, its new report stands in for the old one.
  const running = new Set(reports.filter((r) => r.status === 'generating').map((r) => r.plotId))
  const shown = reports.filter((r) => r.status === 'generating' || !running.has(r.plotId)).sort(byNewest)
  if (!shown.length) return <Empty>No reports yet</Empty>
  return (
    <>
      {shown.map((r) => (
        <ReportRow key={r.id} report={r} />
      ))}
    </>
  )
}

/* ---------- Plots ---------- */

function PlotRow({ plot }: { plot: SavedPlot }) {
  const selected = useApp((s) => s.selectedPlot === plot.id)
  const generating = useApp((s) => s.analysis.stage === 'generating')
  const location = useApp((s) => {
    const p = s.projects[s.activeTabId]
    return p ? projectLocation(p) : ''
  })
  const { selectSavedPlot, zoomToPlot, renamePlot, deletePlot, rerunPlot, editPlot } = useApp.getState()
  const [expanded, setExpanded] = useState(false)
  const [renameTick, setRenameTick] = useState(0)
  const menu = useRowMenu()

  const items: MenuItem[] = [
    { label: 'Rename', onSelect: () => setRenameTick((t) => t + 1) },
    { label: 'Zoom to', onSelect: () => zoomToPlot(plot.id) },
    ...(generating
      ? []
      : [
          { label: 'Change settings and re-run', onSelect: () => editPlot(plot.id) },
          { label: 'Re-run analysis', onSelect: () => rerunPlot(plot.id) },
        ]),
    {
      label: 'Delete',
      onSelect: () => {
        if (window.confirm(`Delete ${plot.name} and its report?`)) deletePlot(plot.id)
      },
    },
  ]

  return (
    <div className="flex flex-col">
      <div className={`${ROW} ${rowState(selected)}`} onContextMenu={menu.onContextMenu}>
        <button
          type="button"
          aria-label={expanded ? `Hide ${plot.name} details` : `Show ${plot.name} details`}
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center justify-center w-4 h-6 ml-1 shrink-0 rounded cursor-pointer hover:bg-black/5"
        >
          <SmallChevronIcon size={12} className={`transition-transform duration-150 ${expanded ? '' : '-rotate-90'}`} />
        </button>
        {/* A div, not a <button>: the name turns into a text field when renaming. */}
        <div
          role="button"
          tabIndex={0}
          aria-current={selected}
          onClick={() => selectSavedPlot(plot.id)}
          onKeyDown={onActivate(() => selectSavedPlot(plot.id))}
          className="flex items-center grow min-w-0 h-full pl-1.5 pr-2 gap-2 text-left cursor-pointer"
        >
          <HexagonIcon size={16} />
          <span className={`flex min-w-0 text-ui-fg text-[13px]/4 ${selected ? 'font-medium' : ''}`}>
            <InlineName value={plot.name} onRename={(name) => renamePlot(plot.id, name)} editTick={renameTick} />
          </span>
        </div>
        <div className="flex items-center pr-1.5 shrink-0">
          <span className="px-1 text-ui-fg-muted text-[12px]/4 whitespace-nowrap group-hover/row:hidden group-focus-within/row:hidden">{formatDrawnArea(plot.area)}</span>
          <MoreButton label={`${plot.name} options`} onClick={menu.openFrom} />
        </div>
        <RowMenu at={menu.at} label={`${plot.name} options`} items={items} onClose={menu.close} />
      </div>
      {expanded && (
        <dl className="flex flex-col pl-[50px] pr-3 pt-0.5 pb-1.5 gap-0.5 text-ui-fg-muted text-[12px]/4">
          <div className="flex gap-1.5">
            <dt className="sr-only">Drawn area</dt>
            <dd>{formatDrawnArea(plot.area)}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="sr-only">Location</dt>
            <dd className="truncate">{location}</dd>
          </div>
          <div className="flex gap-1.5">
            <dt className="sr-only">Created</dt>
            <dd>{new Date(plot.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</dd>
          </div>
          <StatedArea plotId={plot.id} />
        </dl>
      )}
    </div>
  )
}

/**
 * The plot area from the listing, the deed, Catastro or a surveyor (team value team.plot_area_m2),
 * on the plot's latest report. The drawn outline is never the plot: when the two disagree by more
 * than 20% the backend's note says so, here and in the PDF header.
 */
function StatedArea({ plotId }: { plotId: string }) {
  const report = useApp((s) => s.reports.filter((r) => r.plotId === plotId && r.status === 'done').sort(byNewest)[0])
  const tv = report?.teamValues?.['team.plot_area_m2']
  const [open, setOpen] = useState(false)
  const [area, setArea] = useState('')
  const [author, setAuthor] = useState(loadAuthor)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!report?.backendId) return null

  const run = async (job: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await job()
      setOpen(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The area could not be saved.')
    } finally {
      setBusy(false)
    }
  }
  const save = () => {
    const m2 = Number(area.replace(/[\s,]/g, ''))
    if (!area.trim() || !Number.isFinite(m2) || m2 <= 0) return setError('Enter the area in m², e.g. 1025.')
    // "1.025" is 1,025 m² in Spanish writing but 1.025 m² as a number: never store a guess.
    if (m2 < 20) return setError('That is under 20 m². Write the area in m² without dots, e.g. 1025.')
    const name = author.trim()
    if (!name) return setError('Add your name: the area is shown as entered by you.')
    rememberAuthor(name)
    void run(() => useApp.getState().setTeamValue(report.id, 'team.plot_area_m2', m2, name, note.trim() || null))
  }

  const field = 'w-full h-7 px-2 rounded-md bg-white text-ui-fg text-[12px]/4 outline-none [box-shadow:#E2E2E2_0px_0px_0px_1px] focus:[box-shadow:#1A1A1A_0px_0px_0px_1.5px]'
  return (
    <div className="flex flex-col gap-1 pt-1">
      <dt className="sr-only">Plot area (stated)</dt>
      {tv && typeof tv.value === 'number' ? (
        <dd className="flex items-center justify-between gap-2">
          <span className="text-ui-fg">
            {formatArea(tv.value)} stated · {tv.author}
            {tv.note ? ` · ${tv.note}` : ''}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => void run(() => useApp.getState().removeTeamValue(report.id, 'team.plot_area_m2'))}
            className="shrink-0 font-medium text-ui-fg-secondary text-[11px]/3.5 cursor-pointer hover:text-ui-fg disabled:cursor-wait"
          >
            Remove
          </button>
        </dd>
      ) : !open ? (
        <dd>
          <button type="button" onClick={() => setOpen(true)} className="font-medium text-ui-fg-secondary text-[12px]/4 underline-offset-2 cursor-pointer hover:text-ui-fg hover:underline">
            Add the plot area (listing, deed, Catastro)
          </button>
        </dd>
      ) : (
        <dd className="flex flex-col gap-1.5">
          <label className="flex flex-col gap-0.5 text-[11px]/3.5">
            Plot area in m²
            <input value={area} onChange={(e) => setArea(e.currentTarget.value)} inputMode="decimal" placeholder="e.g. 1025" className={field} autoFocus />
          </label>
          <label className="flex flex-col gap-0.5 text-[11px]/3.5">
            Your name
            <input value={author} onChange={(e) => setAuthor(e.currentTarget.value)} maxLength={80} autoComplete="name" className={field} />
          </label>
          <label className="flex flex-col gap-0.5 text-[11px]/3.5">
            Where from? <span className="sr-only">(optional)</span>
            <input value={note} onChange={(e) => setNote(e.currentTarget.value)} maxLength={500} placeholder="Optional, e.g. the listing" className={field} />
          </label>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={save} className="h-7 px-2.5 rounded-md bg-ui-fg font-medium text-white text-[12px]/4 cursor-pointer disabled:cursor-wait">
              Save
            </button>
            <button type="button" onClick={() => setOpen(false)} className="h-7 px-2 rounded-md font-medium text-ui-fg-secondary text-[12px]/4 cursor-pointer hover:bg-ui-track">
              Cancel
            </button>
          </div>
        </dd>
      )}
      {error && (
        <p role="alert" className="text-[#9B1C1C] text-[11px]/3.5">
          {error}
        </p>
      )}
      {report.area?.note && <p className="py-1 px-1.5 rounded-md bg-[#FDF1CF] text-[#7A5600] text-[11px]/3.5">{report.area.note}</p>}
    </div>
  )
}

function PlotsList() {
  const plots = useApp((s) => s.plots)
  if (!plots.length) return <Empty>Draw a plot with Draw plot (P) in the toolbar</Empty>
  return (
    <>
      {plots.map((p) => (
        <PlotRow key={p.id} plot={p} />
      ))}
    </>
  )
}

/* ---------- Left column ---------- */

/**
 * The one left column: project header, then two collapsible sections, Reports (one per plot)
 * and Plots. Always mounted; slides with a transform only (fixed 300px content, so nothing
 * reflows), and is inert while closed. The map's padding eases with the same timing (MapView).
 */
export function LeftPanel({ open }: { open: boolean }) {
  return (
    <aside
      aria-label="Reports and plots"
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
        <div className="min-h-0 grow overflow-y-auto py-2">
          <Section title="Reports">
            <ReportsList />
          </Section>
          <div className="h-px my-2 bg-ui-border" />
          <Section title="Plots">
            <PlotsList />
          </Section>
        </div>
      </div>
    </aside>
  )
}
