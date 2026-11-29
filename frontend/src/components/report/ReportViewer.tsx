import { useEffect, useState, type ReactNode } from 'react'
import { useApp, type Report, type ReportEdits } from '../../store'
import { RESULTS_ORDER, charById, type CharacteristicId, type Result } from '../../data/analysis'
import { reportEdits, reportFileName, reportTitle } from '../../data/reportData'
import { CloseIcon, DocIcon, SpinnerIcon } from '../icons'
import { downloadBlob, renderReportPdf } from './pdf'
import { ensureSnapshot, reportDataFor } from './actions'

/**
 * The report document viewer: a centred modal showing the rendered PDF, with Edit and Download.
 * Edit swaps the PDF for a form (title, introduction, notes, per-characteristic notes, visibility,
 * charts); the analysis values themselves stay read-only. Loaded lazily (pulls in the PDF library).
 */
export default function ReportViewer() {
  const viewer = useApp((s) => s.viewer)
  const report = useApp((s) => (s.viewer ? s.reports.find((r) => r.id === s.viewer!.reportId) : undefined))
  const { closeViewer, setViewerMode } = useApp.getState()

  // Escape closes (capture phase + preventDefault, so the analysis flow's Escape stays out of it).
  useEffect(() => {
    if (!viewer) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      e.stopPropagation()
      if (viewer.mode === 'edit') setViewerMode('view')
      else closeViewer()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [viewer, closeViewer, setViewerMode])

  if (!viewer || !report) return null

  return (
    <div
      className="[font-synthesis:none] fixed inset-0 z-[70] flex items-center justify-center bg-black/30 antialiased"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget && viewer.mode === 'view') closeViewer()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={reportTitle(report)}
        className="flex flex-col w-[860px] max-w-[calc(100vw-32px)] h-[90vh] rounded-xl overflow-hidden bg-ui-surface [box-shadow:#0000002E_0px_0px_0.5px,#00000033_0px_16px_48px]"
      >
        {viewer.mode === 'edit' ? <EditMode report={report} /> : <ViewMode report={report} />}
      </div>
    </div>
  )
}

/* ---------- Toolbar ---------- */

function Toolbar({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex items-center h-12 pl-4 pr-2 gap-2 shrink-0 border-b border-b-ui-border">
      <DocIcon size={16} />
      <h2 className="grow min-w-0 truncate font-medium text-ui-fg text-[13px]/5">{title}</h2>
      {children}
    </div>
  )
}

const BTN = 'h-8 flex items-center px-3 rounded-lg font-medium text-[12px]/4 cursor-pointer disabled:cursor-default disabled:opacity-50'
const BTN_PLAIN = `${BTN} text-ui-fg hover:bg-ui-track`
const BTN_DARK = `${BTN} bg-ui-fg text-white`

function CloseButton() {
  return (
    <button type="button" aria-label="Close" onClick={useApp.getState().closeViewer} className="flex items-center justify-center size-8 rounded-lg cursor-pointer hover:bg-ui-track">
      <CloseIcon size={12} color="var(--ui-icon)" />
    </button>
  )
}

/* ---------- View: the rendered PDF ---------- */

function ViewMode({ report }: { report: Report }) {
  const projectName = useApp((s) => s.projects[s.activeTabId]?.name)
  const messages = useApp((s) => s.messages)
  const resolved = useApp((s) => s.resolved)
  const [doc, setDoc] = useState<{ url: string; blob: Blob } | null>(null)
  const [error, setError] = useState(false)

  // A report from before snapshots: take one now (the map behind the modal fits the plot).
  useEffect(() => {
    void ensureSnapshot(report)
  }, [report])

  useEffect(() => {
    let cancelled = false
    let url: string | null = null
    setError(false)
    renderReportPdf(reportDataFor(report))
      .then((blob) => {
        if (cancelled) return
        url = URL.createObjectURL(blob)
        setDoc({ url, blob })
      })
      .catch(() => !cancelled && setError(true))
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [report, projectName, messages, resolved])

  return (
    <>
      <Toolbar title={reportTitle(report)}>
        <button type="button" onClick={() => useApp.getState().setViewerMode('edit')} className={BTN_PLAIN}>
          Edit
        </button>
        <button type="button" disabled={!doc} onClick={() => doc && downloadBlob(doc.blob, reportFileName(report))} className={BTN_DARK}>
          Download PDF
        </button>
        <CloseButton />
      </Toolbar>
      <div className="relative grow min-h-0 bg-[#E7E7E7]">
        {doc && <iframe key={doc.url} title={`${reportTitle(report)} (PDF)`} src={`${doc.url}#toolbar=0`} className="absolute inset-0 size-full border-0" />}
        {!doc && !error && (
          <div className="absolute inset-0 flex items-center justify-center gap-2 text-ui-fg-muted text-[13px]/5">
            <SpinnerIcon size={14} />
            Rendering PDF…
          </div>
        )}
        {error && <div className="absolute inset-0 flex items-center justify-center text-ui-fg-muted text-[13px]/5">The PDF could not be rendered.</div>}
      </div>
    </>
  )
}

/* ---------- Edit: notes, title, visibility, charts ---------- */

type Pane = 'general' | 'charts' | CharacteristicId

function EditMode({ report }: { report: Report }) {
  const [draft, setDraft] = useState<ReportEdits>(() => reportEdits(report))
  const [pane, setPane] = useState<Pane>('general')
  const { setViewerMode, updateReportEdits } = useApp.getState()
  const ids = RESULTS_ORDER.filter((id) => report.queue.includes(id))
  const patch = (p: Partial<ReportEdits>) => setDraft((d) => ({ ...d, ...p }))

  const save = () => {
    updateReportEdits(report.id, { ...draft, title: draft.title?.trim() || null })
    setViewerMode('view')
  }

  const navItem = (id: Pane, label: string, hidden = false) => (
    <button
      key={id}
      type="button"
      aria-current={pane === id}
      onClick={() => setPane(id)}
      className={`flex items-center h-8 px-3 gap-2 rounded-md text-left text-[13px]/4 cursor-pointer ${pane === id ? 'bg-ui-surface-raised shadow-ui-active font-medium' : 'hover:bg-ui-track'} ${hidden ? 'text-ui-fg-muted' : 'text-ui-fg'}`}
    >
      <span className="grow min-w-0 truncate">{label}</span>
      {hidden && <span className="shrink-0 text-[11px]/3.5">Hidden</span>}
    </button>
  )

  return (
    <>
      <Toolbar title={`Edit · ${reportTitle(report)}`}>
        <button type="button" onClick={() => setViewerMode('view')} className={BTN_PLAIN}>
          Cancel
        </button>
        <button type="button" onClick={save} className={BTN_DARK}>
          Save
        </button>
        {/* No ×: it would drop the typed text without asking. Cancel or Save. */}
      </Toolbar>
      <div className="flex grow min-h-0">
        <nav aria-label="Report sections" className="flex flex-col w-56 shrink-0 p-2 gap-0.5 overflow-y-auto border-r border-r-ui-border">
          {navItem('general', 'Title, introduction & notes')}
          {navItem('charts', 'Charts')}
          <div className="h-px my-2 mx-1 bg-ui-border" />
          {ids.map((id) => navItem(id, charById(id).title, draft.hidden.includes(id)))}
        </nav>
        <div className="grow min-w-0 overflow-y-auto p-5 bg-white">
          {pane === 'general' && (
            <div className="flex flex-col gap-4 max-w-[520px]">
              <Field label="Report title">
                <input
                  value={draft.title ?? ''}
                  placeholder={report.plotName}
                  onChange={(e) => patch({ title: e.target.value })}
                  className={INPUT}
                />
              </Field>
              <Field label="Introduction" hint="Shown on the cover, under the map.">
                <textarea rows={5} value={draft.intro} onChange={(e) => patch({ intro: e.target.value })} className={`${INPUT} h-auto py-2`} />
              </Field>
              <Field label="Notes" hint="Shown in the Notes section, with the open comments on the plot.">
                <textarea rows={6} value={draft.notes} onChange={(e) => patch({ notes: e.target.value })} className={`${INPUT} h-auto py-2`} />
              </Field>
            </div>
          )}

          {pane === 'charts' && (
            <div className="flex flex-col gap-1 max-w-[520px]">
              <p className="mb-2 text-ui-fg-muted text-[12px]/4">
                Charts to include in the PDF, drawn from this analysis' sample points. A chart needs its characteristic in the report and shown.
              </p>
              {(
                [
                  ['slope', 'Slope classes', ['terrain'], 'slope'],
                  ['elevation', 'Elevation of the sample points', ['elevation'], 'elevation'],
                  ['utilities', 'Distances (grid, roads, rivers)', ['electricity', 'road', 'flood'], 'distances'],
                ] as const
              ).map(([key, label, needs, data]) => {
                const shown = needs.some((id) => ids.includes(id) && !draft.hidden.includes(id))
                const hasData = !!report.charts?.[data]
                const available = shown && hasData
                return (
                  <Check
                    key={key}
                    label={label}
                    hint={
                      available ? undefined : !shown ? `Needs ${needs.map((id) => charById(id).title).join(' or ')}` : 'No data for this chart in this run'
                    }
                    disabled={!available}
                    checked={available && draft.charts[key]}
                    onChange={(v) => patch({ charts: { ...draft.charts, [key]: v } })}
                  />
                )
              })}
            </div>
          )}

          {pane !== 'general' && pane !== 'charts' && (
            <CharacteristicPane
              id={pane}
              result={report.results?.[pane]}
              hidden={draft.hidden.includes(pane)}
              note={draft.charNotes[pane] ?? ''}
              onHidden={(h) => patch({ hidden: h ? [...draft.hidden, pane] : draft.hidden.filter((x) => x !== pane) })}
              onNote={(note) => patch({ charNotes: { ...draft.charNotes, [pane]: note } })}
            />
          )}
        </div>
      </div>
    </>
  )
}

function CharacteristicPane({
  id,
  result: r,
  hidden,
  note,
  onHidden,
  onNote,
}: {
  id: CharacteristicId
  result: Result | undefined
  hidden: boolean
  note: string
  onHidden: (hidden: boolean) => void
  onNote: (note: string) => void
}) {
  const c = charById(id)
  return (
    <div className="flex flex-col gap-4 max-w-[520px]">
      <div className="flex flex-col gap-1">
        <h3 className="font-medium text-ui-fg text-[15px]/5">{c.title}</h3>
        {/* Analysis values: read-only. */}
        <div className="flex flex-col p-3 gap-1 rounded-lg bg-ui-surface">
          <div className="font-semibold text-ui-fg text-[18px]/6">{r?.metric ?? 'No data'}</div>
          <div className="text-ui-fg-secondary text-[12px]/4">{r?.summary ?? 'No result for this characteristic. Run the analysis again.'}</div>
          {r?.sourceLine && <div className="text-ui-fg-muted text-[11px]/3.5">{r.sourceLine}</div>}
        </div>
        <p className="text-ui-fg-muted text-[11px]/3.5">Analysis values are read-only.</p>
      </div>
      <Check label="Show in the PDF" checked={!hidden} onChange={(v) => onHidden(!v)} />
      <Field label="Note" hint="Shown under this characteristic in the PDF.">
        <textarea rows={5} value={note} onChange={(e) => onNote(e.target.value)} className={`${INPUT} h-auto py-2`} />
      </Field>
    </div>
  )
}

const INPUT =
  'w-full h-8 px-2.5 rounded-lg bg-white text-ui-fg text-[13px]/5 outline-none [box-shadow:#0000001F_0px_0px_0px_1px] focus:[box-shadow:#1A1A1A_0px_0px_0px_1.5px] placeholder:text-ui-fg-muted resize-y'

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="font-medium text-ui-fg text-[12px]/4">{label}</span>
      {children}
      {hint && <span className="text-ui-fg-muted text-[11px]/3.5">{hint}</span>}
    </label>
  )
}

function Check({ label, hint, checked, disabled, onChange }: { label: string; hint?: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={`flex items-center h-8 gap-2 text-[13px]/4 ${disabled ? 'text-ui-fg-muted' : 'text-ui-fg cursor-pointer'}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="size-3.5 accent-[#1A1A1A]" />
      <span className="grow">{label}</span>
      {hint && <span className="text-ui-fg-muted text-[11px]/3.5">{hint}</span>}
    </label>
  )
}
