import { useState } from 'react'
import { useApp } from '../../store'
import { TEAM_INPUTS, charById, type CharacteristicId, type Result, type ResultStatus } from '../../data/analysis'
import { statusStyleOf } from '../../data/reportData'
import { FLOAT } from '../ui'
import { CharIcon, CloseIcon, InfoIcon } from './icons'

function StatusBadge({ id, result }: { id: CharacteristicId; result: { status: ResultStatus; metric: string } }) {
  const b = statusStyleOf(id, result)
  return (
    <span className="inline-block shrink-0 py-0.75 px-2 rounded-[5px] font-semibold text-[11px]/3.5" style={{ backgroundColor: b.bg, color: b.fg }}>
      {b.label}
    </span>
  )
}

/** Answers are signed: the name is remembered on this browser (there are no accounts). */
const AUTHOR_KEY = 'smart-valley.author'

const enteredOn = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

/**
 * The team's answers for what Locatan does not have (water and sewer, access to the plot, planning
 * class). Each is saved on the server at once: the card, the verdict and the charts re-run without
 * a Locatan call. Shown everywhere as entered by that person, never as source data.
 */
function TeamAnswers({ id, reportId }: { id: CharacteristicId; reportId: string }) {
  const values = useApp((s) => s.reports.find((x) => x.id === reportId)?.teamValues)
  const canSave = useApp((s) => !!s.reports.find((x) => x.id === reportId)?.backendId)
  const [author, setAuthor] = useState(() => {
    try {
      return localStorage.getItem(AUTHOR_KEY) ?? ''
    } catch {
      return ''
    }
  })
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const inputs = TEAM_INPUTS[id] ?? []

  const run = async (key: string, job: () => Promise<void>) => {
    setBusy(key)
    setError(null)
    try {
      await job()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The answer could not be saved.')
    } finally {
      setBusy(null)
    }
  }

  const save = (key: string, value: string) => {
    const name = author.trim()
    if (!name) return setError('Add your name first: the answer is shown as entered by you.')
    try {
      localStorage.setItem(AUTHOR_KEY, name)
    } catch {
      /* storage disabled: the name is just not remembered */
    }
    void run(key, async () => {
      await useApp.getState().setTeamValue(reportId, key, value, name, note.trim() || null)
      setNote('')
    })
  }

  const field = 'w-full h-7 px-2 rounded-md bg-white text-black text-xs/4 outline-none [box-shadow:#E2E2E2_0px_0px_0px_1px] focus:[box-shadow:#1A1A1A_0px_0px_0px_1.5px]'

  return (
    <section aria-label="The team's answer" className="flex flex-col p-3 rounded-[10px] gap-2.5 shrink-0 bg-white">
      <div className="flex flex-col gap-1">
        <div className="font-semibold text-black text-[11px]/3.5">The team's answer</div>
        <p className="text-ui-fg-muted text-[11px]/3.5">
          Not in the open data. Ask the town hall or check on site, then record the answer here. It is shown as entered by you.
        </p>
      </div>

      {!canSave ? (
        <p className="text-ui-fg-secondary text-[11px]/3.5">Re-run the analysis on the plot to add the team's answers.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-ui-fg-secondary text-[11px]/3.5">
              Your name
              <input value={author} onChange={(e) => setAuthor(e.currentTarget.value)} maxLength={80} autoComplete="name" className={field} />
            </label>
            <label className="flex flex-col gap-1 text-ui-fg-secondary text-[11px]/3.5">
              Where from? <span className="sr-only">(optional)</span>
              <input value={note} onChange={(e) => setNote(e.currentTarget.value)} maxLength={500} placeholder="Optional" className={field} />
            </label>
          </div>

          {inputs.map((f) => {
            const tv = values?.[f.key]
            return (
              <div key={f.key} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-black text-xs/4">{f.label}</span>
                  {tv && (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void run(f.key, () => useApp.getState().removeTeamValue(reportId, f.key))}
                      className="font-medium text-ui-fg-secondary text-[11px]/3.5 cursor-pointer hover:text-black disabled:cursor-wait"
                    >
                      Remove
                    </button>
                  )}
                </div>
                <div role="radiogroup" aria-label={f.label} className="flex p-0.5 rounded-lg bg-ui-track">
                  {f.choices.map((c) => {
                    const on = tv?.value === c.value
                    return (
                      <button
                        key={c.value}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        disabled={busy !== null}
                        onClick={() => !on && save(f.key, c.value)}
                        className={`flex items-center justify-center h-7 grow basis-0 px-1 rounded-md text-[11px]/3.5 cursor-pointer disabled:cursor-wait ${
                          on ? 'bg-ui-surface-raised shadow-ui-active font-semibold text-black' : 'text-ui-fg-secondary hover:text-black'
                        }`}
                      >
                        {busy === f.key && !on ? '…' : c.label}
                      </button>
                    )
                  })}
                </div>
                {tv && (
                  <p className="text-ui-fg-muted text-[11px]/3.5">
                    Entered by {tv.author} · {enteredOn(tv.entered_at)}
                    {tv.note ? ` · ${tv.note}` : ''}
                  </p>
                )}
              </div>
            )
          })}

          {error && (
            <p role="alert" className="text-[#9B1C1C] text-[11px]/3.5">
              {error}
            </p>
          )}
        </>
      )}
    </section>
  )
}

/** Board 4 · Detail panel for the selected characteristic (340px, right). */
export function DetailPanel() {
  const id = useApp((s) => s.analysis.selectedResultId)
  const layerVisible = useApp((s) => s.analysis.layerVisible)
  const reportId = useApp((s) => s.analysis.reportId)
  const result = useApp((s) => (id ? s.reports.find((x) => x.id === s.analysis.reportId)?.results?.[id] : undefined))
  const { selectResult, toggleResultLayer } = useApp.getState()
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
          <StatusBadge id={id} result={r} />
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

        {reportId && TEAM_INPUTS[id] && <TeamAnswers key={`${reportId}-${id}`} id={id} reportId={reportId} />}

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

        <p className="text-ui-fg-muted text-[11px]/3.5">Click the plot on the map to see every result at once.</p>

        {/* "Comment on this" comes back with comments on the map (PLAN.md, Next). */}
        {r.layer && (
          <button
            type="button"
            aria-pressed={layerVisible}
            onClick={toggleResultLayer}
            className="h-9 flex items-center justify-center shrink-0 rounded-lg [box-shadow:#0000001F_0px_0px_0px_0.5px,#00000014_0px_1px_2px] bg-white font-medium text-black text-xs/4 cursor-pointer"
          >
            {layerVisible ? 'Hide layer on the map' : 'Show layer on the map'}
          </button>
        )}
      </div>
    </section>
  )
}
