import { create } from 'zustand'
import { byNewest, useApp, type Report } from '../../store'
import {
  RESULTS,
  VERDICT_CHIP,
  charById,
  formatArea,
  orderResults,
  plotStats,
  verdict,
  verdictLevel,
  type CharacteristicId,
  type ResultStatus,
} from '../../data/analysis'
import { ACTIVE_TILE } from '../ui'
import { ChevronRightIcon, SpinnerIcon } from '../icons'
import { BackIcon, CharIcon, SmallCaretIcon, StarIcon } from './icons'

export const hhmm = (t: number | null) => (t ? new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '')

const BADGE: Record<ResultStatus, { label: string; cls: string }> = {
  good: { label: 'Good', cls: 'bg-[#DDF2E5] text-[#1F6B3E]' },
  look: { label: 'Look at', cls: 'bg-[#FDF1CF] text-[#7A5600]' },
  flag: { label: 'Red flag', cls: 'bg-[#FBE3E3] text-[#9B1C1C]' },
}

export function StatusBadge({ status, size = 'sm' }: { status: ResultStatus; size?: 'sm' | 'md' | 'lg' }) {
  const b = BADGE[status]
  const pad = size === 'sm' ? 'py-px px-1.5 rounded-sm text-[10px]/3' : size === 'md' ? 'py-0.5 px-1.5 rounded-sm text-[10px]/3' : 'py-0.75 px-2 rounded-[5px] text-[11px]/3.5'
  return <span className={`inline-block shrink-0 font-semibold ${pad} ${b.cls}`}>{b.label}</span>
}

/** "Plot 08 · Vallvidrera" → "Plot 08". */
const shortPlotName = (name: string) => name.split(' · ')[0]

/* ---------- View B · Reports (inside the left column) ---------- */

/**
 * The report list (grouped by plot, newest first) or one report: generating → results cards.
 * Back goes to the list when there are several reports, otherwise to Map contents.
 */
export function ReportsView() {
  const reports = useApp((s) => s.reports)
  const selectedId = useApp((s) => s.selectedReportId)
  const { setLeftView, openReport } = useApp.getState()
  const report = reports.find((r) => r.id === selectedId) ?? null
  const backToList = report !== null && reports.length > 1

  return (
    <>
      <div className="flex items-center h-12 pl-2 pr-3 gap-1 shrink-0 border-b border-b-ui-border">
        <button
          type="button"
          aria-label={backToList ? 'Back to all reports' : 'Back to map contents'}
          onClick={() => (backToList ? openReport(null) : setLeftView('contents'))}
          className="flex items-center justify-center size-8 rounded-lg cursor-pointer hover:bg-ui-track"
        >
          <BackIcon size={20} />
        </button>
        <h2 className="grow min-w-0 truncate font-medium text-ui-fg text-[15px]/5">Reports</h2>
        {report && <span className="shrink-0 text-ui-fg-muted text-[11px]/3.5">{hhmm(report.startedAt)}</span>}
      </div>
      <div className="min-h-0 grow overflow-y-auto">{report ? <ReportBody report={report} /> : <ReportList />}</div>
    </>
  )
}

/* ---------- List of reports, grouped by plot ---------- */

function ReportList() {
  const reports = useApp((s) => s.reports)
  const plots = useApp((s) => s.plots)
  const resolved = useApp((s) => s.analysis.resolved)
  const openReport = useApp((s) => s.openReport)

  if (!reports.length) return <div className="py-10 px-6 text-center text-ui-fg-muted text-[13px]/5">No reports yet.</div>

  // Groups ordered by their newest report.
  const groups: { plotId: string; items: Report[] }[] = []
  for (const r of [...reports].sort(byNewest)) {
    const g = groups.find((x) => x.plotId === r.plotId)
    if (g) g.items.push(r)
    else groups.push({ plotId: r.plotId, items: [r] })
  }

  return (
    <div className="flex flex-col py-2 px-2 gap-2">
      {groups.map((g) => {
        const name = plots.find((p) => p.id === g.plotId)?.name ?? g.items[0].plotName
        return (
          <section key={g.plotId} aria-label={name} className="flex flex-col">
            <h3 className="h-7 flex items-center px-2 truncate font-[550] text-ui-fg-muted text-[11px]/3.5">{name}</h3>
            {g.items.map((r) => {
              const generating = r.status === 'generating'
              const chip = VERDICT_CHIP[verdictLevel(r.queue)]
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => openReport(r.id)}
                  className="flex items-center h-12 px-2 gap-2.5 rounded-lg text-left cursor-pointer hover:bg-ui-track"
                >
                  <span className="flex items-center justify-center size-4 shrink-0">
                    {generating ? <SpinnerIcon /> : <span className="size-2 rounded-full" style={{ backgroundColor: chip.dot }} />}
                  </span>
                  <span className="flex flex-col grow min-w-0">
                    <span className="truncate text-ui-fg text-[13px]/4.5">
                      {shortPlotName(name)} · {hhmm(r.startedAt)}
                    </span>
                    <span className="truncate text-ui-fg-muted text-[11px]/3.5">
                      {generating ? `Generating… ${resolved}/${r.queue.length}` : `${chip.label} · ${r.queue.length} characteristics`}
                    </span>
                  </span>
                  <ChevronRightIcon size={16} color="var(--ui-fg-muted)" />
                </button>
              )
            })}
          </section>
        )
      })}
    </div>
  )
}

/* ---------- One report ---------- */

function ReportBody({ report }: { report: Report }) {
  // Only the report loaded into the analysis is live (generating, or selectable on the map).
  const live = useApp((s) => s.analysis.reportId === report.id)
  const generating = report.status === 'generating'
  return (
    <>
      <div className="flex flex-col pt-3 pb-2.5 px-3 gap-2.5">
        {generating ? <ProgressCard report={report} /> : <VerdictCard queue={report.queue} />}
        <Filters generating={generating} />
      </div>
      {generating ? <GeneratingCards queue={report.queue} /> : <ResultCards queue={report.queue} selectable={live} />}
    </>
  )
}

function ProgressCard({ report }: { report: Report }) {
  const resolved = useApp((s) => s.analysis.resolved)
  const total = report.queue.length
  const area = plotStats(report.vertices)?.area ?? 0
  const pct = total ? resolved / total : 0
  return (
    <div className="flex flex-col p-3 rounded-[10px] gap-2 bg-white">
      <div className="flex items-center justify-between gap-2">
        <div className="font-semibold text-black text-xs/4">Generating report…</div>
        <div className="shrink-0 text-ui-fg-muted text-[11px]/3.5">
          {shortPlotName(report.plotName)} · {hhmm(report.startedAt)}
        </div>
      </div>
      <div className="text-ui-fg-secondary text-[11px]/3.5">Reading official terrain, flood and planning data for {formatArea(area)}.</div>
      <div role="progressbar" aria-label="Report progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={resolved} className="h-1 flex rounded-xs shrink-0 bg-ui-track">
        <div className="h-1 rounded-xs bg-ui-fg transition-[width] duration-500 ease-out" style={{ width: `${Math.round(pct * 100)}%` }} />
      </div>
    </div>
  )
}

function VerdictCard({ queue }: { queue: CharacteristicId[] }) {
  const v = verdict(queue)
  return (
    <div className="flex items-center p-3 rounded-[10px] gap-3 bg-white">
      <div className="flex items-center justify-center rounded-[10px] shrink-0 size-9" style={{ backgroundColor: v.tint }}>
        <div className="rounded-full shrink-0 size-3" style={{ backgroundColor: v.dot }} />
      </div>
      <div className="flex flex-col grow basis-0 min-w-0 gap-0.5">
        <div className="font-semibold text-black text-[13px]/4">{v.title}</div>
        <div className="text-ui-fg-secondary text-[11px]/3.5">{v.summary}</div>
      </div>
      {/* Mock: no export backend yet; prints the page. */}
      <button type="button" onClick={() => window.print()} className="h-7.5 flex items-center px-2.5 rounded-lg shrink-0 bg-ui-fg font-medium text-white text-[11px]/3.5 cursor-pointer">
        Export
      </button>
    </div>
  )
}

/* ---------- Filters ---------- */

function Filters({ generating }: { generating: boolean }) {
  const { byStatus, starredOnly } = useFilters()
  const setByStatus = (v: boolean) => useFilters.setState({ byStatus: v })
  const setStarredOnly = (v: boolean) => useFilters.setState({ starredOnly: v })
  return (
    <div className="flex items-center gap-1.5">
      <div role="radiogroup" aria-label="Group" className="flex p-0.5 rounded-lg bg-ui-track">
        {(
          [
            [true, 'By status'],
            [false, 'All'],
          ] as const
        ).map(([v, label]) => {
          const on = byStatus === v
          return (
            <button
              key={label}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setByStatus(v)}
              className={`h-6.5 flex items-center px-2 rounded-md text-[11px]/3.5 whitespace-nowrap cursor-pointer ${on ? `${ACTIVE_TILE} font-medium text-black` : 'text-ui-fg-muted'}`}
            >
              {label}
            </button>
          )
        })}
      </div>
      <div className="h-7.5 flex items-center px-2 rounded-lg gap-1 whitespace-nowrap [box-shadow:#0000001F_0px_0px_0px_0.5px] bg-white">
        <span className="text-black text-[11px]/3.5">Sort: Risk</span>
        <SmallCaretIcon />
      </div>
      <button
        type="button"
        aria-pressed={starredOnly}
        disabled={generating}
        onClick={() => setStarredOnly(!starredOnly)}
        className={`h-7.5 flex items-center px-2 rounded-lg gap-1 text-[11px]/3.5 cursor-pointer disabled:cursor-default ${starredOnly ? `${ACTIVE_TILE} text-black` : 'text-ui-fg-muted'}`}
      >
        <StarIcon color={starredOnly ? '#1A1A1A' : '#8C8C8C'} filled={starredOnly} />
        Starred
      </button>
    </div>
  )
}

/** List filters: view-only state shared by the filter bar and the list. */
const useFilters = create<{ byStatus: boolean; starredOnly: boolean }>(() => ({ byStatus: true, starredOnly: false }))

/* ---------- Generating cards ---------- */

function GeneratingCards({ queue }: { queue: CharacteristicId[] }) {
  const resolved = useApp((s) => s.analysis.resolved)
  return (
    <div className="flex flex-col pb-3 px-3 gap-2" aria-live="polite">
      {queue.map((id, i) => (i < resolved ? <ResolvedCard key={id} id={id} /> : i === resolved ? <AnalysingCard key={id} id={id} /> : <PendingCard key={id} id={id} />))}
    </div>
  )
}

function ResolvedCard({ id }: { id: CharacteristicId }) {
  const r = RESULTS[id]
  const c = charById(id)
  return (
    <div className="flex p-2.5 rounded-[10px] gap-3 bg-white">
      <div className="flex items-center justify-center shrink-0 rounded-lg bg-[#F1F2EF] size-12">
        <CharIcon id={id} size={22} strokeWidth={1.5} />
      </div>
      <div className="flex flex-col grow basis-0 min-w-0 gap-0.75">
        <div className="flex justify-between gap-2">
          <div className="font-semibold text-black text-[13px]/4">{c.title}</div>
          <StatusBadge status={r.status} size="md" />
        </div>
        <div className="text-black text-xs/4">{r.summary}</div>
        <div className="text-ui-fg-muted text-[10px]/3">{c.source}</div>
      </div>
    </div>
  )
}

function AnalysingCard({ id }: { id: CharacteristicId }) {
  const c = charById(id)
  return (
    <div className="flex p-2.5 rounded-[10px] gap-3 [box-shadow:#1A1A1A_0px_0px_0px_1px] bg-white">
      <div className="flex items-center justify-center shrink-0 rounded-lg relative bg-[#F1F2EF] size-12">
        <CharIcon id={id} size={22} strokeWidth={1.5} />
        <div className="absolute -left-1 -top-1.5 py-0.5 px-1.5 rounded-sm bg-[#FFD84D] font-bold text-[#3A3200] text-[9px]/3">Analysing</div>
      </div>
      <div className="flex flex-col grow basis-0 min-w-0 pt-0.5 gap-1.75">
        <div className="font-semibold text-black text-[13px]/4">{c.title}</div>
        <div className="text-ui-fg-muted text-[11px]/3.5">{c.analysingHint}</div>
        <div className="sv-shimmer w-27.5 h-3 rounded-md shrink-0" />
      </div>
    </div>
  )
}

function PendingCard({ id }: { id: CharacteristicId }) {
  const c = charById(id)
  const [w1, w2] = c.skeleton
  return (
    <div className="flex opacity-75 p-2.5 rounded-[10px] gap-3 bg-white">
      <div className="sv-shimmer-tile shrink-0 rounded-lg size-12" />
      <div className="flex flex-col grow basis-0 min-w-0 pt-1 gap-2">
        <div className="font-semibold text-ui-fg-muted text-[13px]/4">{c.title}</div>
        <div className="sv-shimmer h-2.5 rounded-[5px] shrink-0 max-w-full" style={{ width: w1 }} />
        <div className="h-2 rounded-sm shrink-0 max-w-full bg-[#EDEDED]" style={{ width: w2 }} />
      </div>
    </div>
  )
}

/* ---------- Result cards ---------- */

/** `selectable`: this report is the one on the map, so a card can open its layer + details. */
function ResultCards({ queue, selectable }: { queue: CharacteristicId[]; selectable: boolean }) {
  const selectedId = useApp((s) => (selectable ? s.analysis.selectedResultId : null))
  const starred = useApp((s) => s.analysis.starred)
  const selectResult = useApp((s) => s.selectResult)
  const { byStatus, starredOnly } = useFilters()
  const ids = orderResults(queue, byStatus).filter((id) => !starredOnly || starred.includes(id))

  return (
    <div className="flex flex-col pb-3 px-3 gap-1.5">
      {ids.length === 0 && <div className="py-6 text-center text-ui-fg-muted text-[11px]/3.5">No starred characteristics yet.</div>}
      {ids.map((id) => {
        const r = RESULTS[id]
        const c = charById(id)
        const on = id === selectedId
        return (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            disabled={!selectable}
            onClick={() => selectResult(on ? null : id)}
            className={`flex items-center p-2 rounded-[10px] gap-3 bg-white text-left cursor-pointer disabled:cursor-default ${on ? '[box-shadow:#1A1A1A_0px_0px_0px_1.5px]' : 'enabled:hover:[box-shadow:#E2E2E2_0px_0px_0px_1px]'}`}
          >
            <span className={`flex items-center justify-center shrink-0 rounded-lg size-11 ${on ? 'bg-[#FDF1CF]' : 'bg-[#F1F2EF]'}`}>
              <CharIcon id={id} size={20} strokeWidth={1.5} />
            </span>
            <span className="flex flex-col grow basis-0 min-w-0 gap-0.5">
              <span className="flex justify-between gap-2">
                <span className="font-semibold text-black text-xs/4">{c.title}</span>
                <StatusBadge status={r.status} />
              </span>
              <span className="text-black text-xs/4">{r.summary}</span>
              <span className="text-ui-fg-muted text-[10px]/3">{c.source}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
