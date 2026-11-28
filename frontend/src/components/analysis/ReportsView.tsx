import { useState } from 'react'
import { create } from 'zustand'
import { useApp } from '../../store'
import { RESULTS, charById, formatArea, orderResults, plotStats, verdict, type CharacteristicId, type ResultStatus } from '../../data/analysis'
import { ACTIVE_TILE, FLOAT, Tooltip } from '../ui'
import { BackIcon, CharIcon, SidebarIcon, SmallCaretIcon, StarIcon } from './icons'

const hhmm = (t: number | null) => (t ? new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '')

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

/** Boards 3 + 4 · Land report (400px panel, left). */
export function ReportPanel() {
  const stage = useApp((s) => s.analysis.stage)
  const startedAt = useApp((s) => s.analysis.startedAt)
  const queue = useApp((s) => s.analysis.queue)
  const backToConfigure = useApp((s) => s.backToConfigure)
  const [collapsed, setCollapsed] = useState(false)
  const generating = stage === 'generating'

  return (
    <section
      aria-label="Land report"
      className={`[font-synthesis:none] fixed z-40 left-3 top-3 w-100 ${collapsed ? '' : 'bottom-3 max-h-219'} flex flex-col rounded-[13px] overflow-clip antialiased text-xs/4 ${FLOAT}`}
    >
      <div className={`flex flex-col ${generating ? 'p-4' : 'pt-4 pb-3 px-4'} gap-2.5 ${collapsed ? '' : 'border-b border-b-ui-border'}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Back to analysis settings" onClick={backToConfigure} className="flex -m-1 p-1 rounded-[5px] cursor-pointer hover:bg-ui-track">
              <BackIcon />
            </button>
            <h2 className="font-semibold text-black text-sm/4.5">Land report</h2>
            {!generating && (
              <span className="text-ui-fg-muted text-[11px]/3.5">
                {hhmm(startedAt)} · {queue.length} characteristics
              </span>
            )}
          </div>
          <div className="relative group">
            <button
              type="button"
              aria-label={collapsed ? 'Expand report' : 'Collapse report'}
              aria-expanded={!collapsed}
              onClick={() => setCollapsed(!collapsed)}
              className="flex -m-1 p-1 rounded-[5px] cursor-pointer hover:bg-ui-track"
            >
              <SidebarIcon />
            </button>
            <Tooltip label={collapsed ? 'Expand report' : 'Collapse report'} side="bottom" align="end" />
          </div>
        </div>
        {!collapsed && (
          <>
            {generating ? <ProgressCard /> : <VerdictCard />}
            <Filters generating={generating} />
          </>
        )}
      </div>
      {!collapsed && <div className="min-h-0 overflow-y-auto">{generating ? <GeneratingCards /> : <ResultCards />}</div>}
    </section>
  )
}

/* ---------- Header cards ---------- */

function ProgressCard() {
  const startedAt = useApp((s) => s.analysis.startedAt)
  const queue = useApp((s) => s.analysis.queue)
  const resolved = useApp((s) => s.analysis.resolved)
  const vertices = useApp((s) => s.analysis.vertices)
  const area = plotStats(vertices)?.area ?? 0
  const pct = queue.length ? resolved / queue.length : 0
  return (
    <div className="flex flex-col p-3 rounded-[10px] gap-2 bg-white">
      <div className="flex items-center justify-between">
        <div className="font-semibold text-black text-xs/4">Generating report…</div>
        <div className="text-ui-fg-muted text-[11px]/3.5">Plot 08 · {hhmm(startedAt)}</div>
      </div>
      <div className="text-ui-fg-secondary text-[11px]/3.5">Reading official terrain, flood and planning data for {formatArea(area)}.</div>
      <div
        role="progressbar"
        aria-label="Report progress"
        aria-valuemin={0}
        aria-valuemax={queue.length}
        aria-valuenow={resolved}
        className="h-1 flex rounded-xs shrink-0 bg-ui-track"
      >
        <div className="h-1 rounded-xs bg-ui-fg transition-[width] duration-500 ease-out" style={{ width: `${Math.round(pct * 100)}%` }} />
      </div>
    </div>
  )
}

function VerdictCard() {
  const queue = useApp((s) => s.analysis.queue)
  const v = verdict(queue)
  return (
    <div className="flex items-center p-3 rounded-[10px] gap-3 bg-white">
      <div className="flex items-center justify-center rounded-[10px] shrink-0 size-9" style={{ backgroundColor: v.tint }}>
        <div className="rounded-full shrink-0 size-3" style={{ backgroundColor: v.dot }} />
      </div>
      <div className="flex flex-col grow basis-0 gap-0.5">
        <div className="font-semibold text-black text-sm/4.5">{v.title}</div>
        <div className="text-ui-fg-secondary text-[11px]/3.5">{v.summary}</div>
      </div>
      {/* Mock: no export backend yet; prints the page. */}
      <button type="button" onClick={() => window.print()} className="h-7.5 flex items-center px-2.5 rounded-lg bg-ui-fg font-medium text-white text-[11px]/3.5 cursor-pointer">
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
    <div className="flex items-center gap-2">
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
              className={`h-6.5 flex items-center px-2.5 rounded-md text-[11px]/3.5 cursor-pointer ${on ? `${ACTIVE_TILE} font-medium text-black` : 'text-ui-fg-muted'}`}
            >
              {label}
            </button>
          )
        })}
      </div>
      {/* Board 3 uses an SVG caret, board 4 a ▾ glyph; both are drawn with the SVG. */}
      <div className="h-7.5 flex items-center px-2.5 rounded-lg gap-1 [box-shadow:#0000001F_0px_0px_0px_0.5px] bg-white">
        <span className="text-black text-[11px]/3.5">Sort: Risk</span>
        <SmallCaretIcon />
      </div>
      <button
        type="button"
        aria-pressed={starredOnly}
        disabled={generating}
        onClick={() => setStarredOnly(!starredOnly)}
        className={`h-7.5 flex items-center px-2.5 rounded-lg gap-1 text-[11px]/3.5 cursor-pointer disabled:cursor-default ${starredOnly ? `${ACTIVE_TILE} text-black` : 'text-ui-fg-muted'}`}
      >
        <StarIcon color={starredOnly ? '#1A1A1A' : '#8C8C8C'} filled={starredOnly} />
        Starred
      </button>
    </div>
  )
}

/** List filters: view-only state shared by the filter bar and the list. */
const useFilters = create<{ byStatus: boolean; starredOnly: boolean }>(() => ({ byStatus: true, starredOnly: false }))

/* ---------- Generating cards (board 3) ---------- */

function GeneratingCards() {
  const queue = useApp((s) => s.analysis.queue)
  const resolved = useApp((s) => s.analysis.resolved)
  return (
    <div className="flex flex-col p-3 gap-2" aria-live="polite">
      {queue.map((id, i) => (i < resolved ? <ResolvedCard key={id} id={id} /> : i === resolved ? <AnalysingCard key={id} id={id} /> : <PendingCard key={id} id={id} />))}
    </div>
  )
}

function ResolvedCard({ id }: { id: CharacteristicId }) {
  const r = RESULTS[id]
  const c = charById(id)
  return (
    <div className="flex p-2.5 rounded-[10px] gap-3 bg-white">
      <div className="flex items-center justify-center shrink-0 rounded-lg bg-[#F1F2EF] size-16">
        <CharIcon id={id} size={26} strokeWidth={1.5} />
      </div>
      <div className="flex flex-col grow basis-0 gap-0.75">
        <div className="flex justify-between">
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
      <div className="flex items-center justify-center shrink-0 rounded-lg relative bg-[#F1F2EF] size-16">
        <CharIcon id={id} size={26} strokeWidth={1.5} />
        <div className="absolute -left-1 -top-1.5 py-0.5 px-1.5 rounded-sm bg-[#FFD84D] font-bold text-[#3A3200] text-[9px]/3">Analysing</div>
      </div>
      <div className="flex flex-col grow basis-0 pt-0.5 gap-1.75">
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
      <div className="sv-shimmer-tile shrink-0 rounded-lg size-16" />
      <div className="flex flex-col grow basis-0 pt-1 gap-2">
        <div className="font-semibold text-ui-fg-muted text-[13px]/4">{c.title}</div>
        <div className="sv-shimmer h-2.5 rounded-[5px] shrink-0" style={{ width: w1 }} />
        <div className="h-2 rounded-sm shrink-0 bg-[#EDEDED]" style={{ width: w2 }} />
      </div>
    </div>
  )
}

/* ---------- Result cards (board 4) ---------- */

function ResultCards() {
  const queue = useApp((s) => s.analysis.queue)
  const selectedId = useApp((s) => s.analysis.selectedResultId)
  const starred = useApp((s) => s.analysis.starred)
  const selectResult = useApp((s) => s.selectResult)
  const { byStatus, starredOnly } = useFilters()
  const ids = orderResults(queue, byStatus).filter((id) => !starredOnly || starred.includes(id))

  return (
    <div className="flex flex-col py-2.5 px-3 gap-1.5">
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
            onClick={() => selectResult(on ? null : id)}
            className={`flex items-center p-2 rounded-[10px] gap-3 bg-white text-left cursor-pointer ${on ? '[box-shadow:#1A1A1A_0px_0px_0px_1.5px]' : 'hover:[box-shadow:#E2E2E2_0px_0px_0px_1px]'}`}
          >
            <span className={`flex items-center justify-center shrink-0 rounded-lg size-12 ${on ? 'bg-[#FDF1CF]' : 'bg-[#F1F2EF]'}`}>
              <CharIcon id={id} size={22} strokeWidth={1.5} />
            </span>
            <span className="flex flex-col grow basis-0 gap-0.5">
              <span className="flex justify-between">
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
