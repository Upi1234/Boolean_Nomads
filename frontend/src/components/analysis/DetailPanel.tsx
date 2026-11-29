import { useApp } from '../../store'
import { charById, type Result, type ResultStatus } from '../../data/analysis'
import { STATUS_STYLE } from '../../data/reportData'
import { FLOAT } from '../ui'
import { BubbleIcon, CharIcon, CloseIcon, InfoIcon, StarIcon } from './icons'

function StatusBadge({ status }: { status: ResultStatus }) {
  const b = STATUS_STYLE[status]
  return (
    <span className="inline-block shrink-0 py-0.75 px-2 rounded-[5px] font-semibold text-[11px]/3.5" style={{ backgroundColor: b.bg, color: b.fg }}>
      {b.label}
    </span>
  )
}

/** Board 4 · Detail panel for the selected characteristic (340px, right). */
export function DetailPanel() {
  const id = useApp((s) => s.analysis.selectedResultId)
  const layerVisible = useApp((s) => s.analysis.layerVisible)
  const starred = useApp((s) => (id ? s.analysis.starred.includes(id) : false))
  const result = useApp((s) => (id ? s.reports.find((x) => x.id === s.analysis.reportId)?.results?.[id] : undefined))
  const { selectResult, toggleResultLayer, toggleStar, setTool } = useApp.getState()
  if (!id) return null
  const c = charById(id)
  // No result (run failed, or a report from before real data): say so, never show a figure.
  const r: Result = result ?? {
    id, status: 'unknown', summary: 'No data', metric: 'No data', metricCaption: 'not analysed',
    meaning: 'There is no result for this characteristic. Run the analysis again.', rows: [], sourceLine: '',
    measurements: [], layer: null, criteria: '',
  }

  return (
    <section
      aria-label={`${c.title} details`}
      className={`[font-synthesis:none] fixed z-40 right-3 top-18 w-85 max-h-[calc(100%-144px)] flex flex-col rounded-[13px] overflow-clip antialiased text-xs/4 ${FLOAT}`}
    >
      <div className="flex items-center justify-between h-12 pr-3.5 pl-4 shrink-0 border-b border-b-ui-border">
        <div className="flex items-center gap-2">
          <CharIcon id={id} size={16} />
          <h2 className="font-semibold text-black text-[13px]/4">{c.title}</h2>
        </div>
        <div className="flex gap-3.5">
          <button type="button" aria-label={starred ? 'Unstar' : 'Star'} aria-pressed={starred} onClick={() => toggleStar(id)} className="flex -m-1 p-1 rounded-[5px] cursor-pointer hover:bg-ui-track">
            <StarIcon size={15} color={starred ? '#E3A008' : '#3D3D3D'} filled={starred} />
          </button>
          <button type="button" aria-label="Close details" onClick={() => selectResult(null)} className="flex -m-1 p-1 rounded-[5px] cursor-pointer hover:bg-ui-track">
            <CloseIcon size={15} />
          </button>
        </div>
      </div>

      <div className="flex flex-col p-4 gap-3.5 overflow-y-auto">
        <div className="flex items-end justify-between">
          <div className="flex flex-col gap-0.5">
            <div className="tracking-[-0.02em] font-bold text-black text-[32px]/9">{r.metric}</div>
            <div className="text-ui-fg-secondary text-xs/4">{r.metricCaption}</div>
          </div>
          <StatusBadge status={r.status} />
        </div>

        <div className="flex flex-col p-3 rounded-[10px] gap-1.5 bg-white">
          <div className="font-semibold text-black text-[11px]/3.5">What this means for building a house</div>
          <p className="text-ui-icon text-xs/4.5">{r.meaning}</p>
        </div>

        <div className="flex flex-col rounded-[10px] overflow-clip shrink-0 bg-white">
          {r.rows.map(([label, value], i) => (
            <div key={label} className={`flex justify-between gap-3 py-2.5 px-3 ${i < r.rows.length - 1 ? 'border-b border-b-[#F0F0F0]' : ''}`}>
              <div className="text-ui-fg-secondary text-xs/4">{label}</div>
              <div className="font-medium text-black text-xs/4 text-right">{value}</div>
            </div>
          ))}
        </div>

        {r.criteria && (
          // How the status above was decided: the team's own thresholds, never a legal rule.
          <div className="flex flex-col p-3 rounded-[10px] gap-1 bg-white">
            <div className="font-semibold text-black text-[11px]/3.5">Team criteria · not a planning or legal rule</div>
            <p className="text-ui-fg-secondary text-[11px]/4">{r.criteria}</p>
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <InfoIcon />
          <div className="text-ui-fg-muted text-[11px]/3.5">{r.sourceLine}</div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTool('comment')}
            className="h-9 flex items-center justify-center grow basis-0 rounded-lg gap-1.5 bg-ui-fg font-medium text-white text-xs/4 cursor-pointer"
          >
            <BubbleIcon />
            Comment on this
          </button>
          {r.layer && <button
            type="button"
            aria-pressed={layerVisible}
            onClick={toggleResultLayer}
            className="h-9 flex items-center px-3.5 rounded-lg [box-shadow:#0000001F_0px_0px_0px_0.5px,#00000014_0px_1px_2px] bg-white font-medium text-black text-xs/4 cursor-pointer"
          >
            {layerVisible ? 'Hide layer' : 'Show layer'}
          </button>}
        </div>
      </div>
    </section>
  )
}
