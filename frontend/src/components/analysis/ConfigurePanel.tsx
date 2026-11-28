import type { ReactNode } from 'react'
import { CONFIG_STEPS, useApp, type ConfigStep } from '../../store'
import { CHARACTERISTICS, INTENTS, charById, estimateSeconds, formatArea, formatLength, plotStats, type Characteristic } from '../../data/analysis'
import { ACTIVE_TILE, FLOAT, Tooltip } from '../ui'
import { CharIcon, CloseIcon, HelpCircleIcon, RefreshIcon, TickIcon } from './icons'
import { DrawPlotIcon } from '../icons'

/** Selected card: 1px ink ring. Unselected: 1px #E2E2E2 ring on #FAFAFA. */
const RING_ON = '[box-shadow:#1A1A1A_0px_0px_0px_1px] bg-white'
const RING_OFF = '[box-shadow:#E2E2E2_0px_0px_0px_1px] bg-[#FAFAFA]'
const BUTTON_WHITE = 'h-9 flex items-center px-3.5 rounded-lg [box-shadow:#0000001F_0px_0px_0px_0.5px,#00000014_0px_1px_2px] bg-white font-medium text-black text-[13px]/4 cursor-pointer'

/** Board 2 · Configure analysis (640px panel, right). */
export function ConfigurePanel() {
  const step = useApp((s) => s.analysis.configStep)
  const selected = useApp((s) => s.analysis.selected)
  const intent = useApp((s) => s.analysis.intent)
  const { setConfigStep, exitAnalysis, resetCharacteristics, generateReport } = useApp.getState()
  const index = CONFIG_STEPS.findIndex((s) => s.id === step)

  const done: Record<ConfigStep, boolean> = { plot: true, what: selected.length > 0, intent: !!intent, review: false }

  const back = () => {
    if (index === 0) useApp.setState((s) => ({ tool: 'draw', analysis: { ...s.analysis, stage: 'drawing' } }))
    else setConfigStep(CONFIG_STEPS[index - 1].id)
  }
  const next = () => setConfigStep(CONFIG_STEPS[Math.min(index + 1, CONFIG_STEPS.length - 1)].id)

  return (
    <section
      aria-label="Plot analysis"
      className={`[font-synthesis:none] fixed z-40 right-3 top-18 bottom-18 w-160 max-h-189 flex flex-col rounded-[13px] overflow-clip antialiased text-xs/4 ${FLOAT}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between h-13 shrink-0 pr-3.5 pl-4 border-b border-b-ui-border">
        <div className="flex items-center gap-2.5">
          <DrawPlotIcon size={18} strokeWidth={1.5} color="#1A1A1A" />
          <h2 className="font-semibold text-black text-sm/4.5">Plot analysis</h2>
        </div>
        <div className="flex items-center gap-4">
          <IconButton label="About this analysis" onClick={() => setConfigStep('what')}>
            <HelpCircleIcon />
          </IconButton>
          <IconButton label="Reset choices" onClick={resetCharacteristics}>
            <RefreshIcon />
          </IconButton>
          <IconButton label="Close" onClick={exitAnalysis}>
            <CloseIcon />
          </IconButton>
        </div>
      </div>

      <div className="flex min-h-0 grow basis-0">
        {/* Steps */}
        <nav aria-label="Steps" className="w-46 shrink-0 flex flex-col py-3 px-2 gap-0.5 border-r border-r-ui-border">
          {CONFIG_STEPS.map((s) => {
            const active = s.id === step
            return (
              <button
                key={s.id}
                type="button"
                aria-current={active ? 'step' : undefined}
                onClick={() => setConfigStep(s.id)}
                className={`flex items-center h-9 px-2.5 rounded-lg gap-2.5 shrink-0 text-left cursor-pointer ${active ? ACTIVE_TILE : 'hover:bg-ui-track'}`}
              >
                {done[s.id] ? (
                  <span className="flex items-center justify-center rounded-full shrink-0 bg-[#2E9E5B] size-4.5">
                    <TickIcon size={10} color="#FFFFFF" strokeWidth={3} />
                  </span>
                ) : (
                  <span className="rounded-full shrink-0 border-[1.5px] border-[#BDBDBD] size-4.5" />
                )}
                <span className={`text-xs/4 ${active ? 'font-semibold text-black' : done[s.id] ? 'text-black' : 'text-ui-fg-muted'}`}>{s.label}</span>
              </button>
            )
          })}
        </nav>

        {/* Step content */}
        <div className="flex flex-col min-w-0 grow basis-0 py-5 px-5.5 gap-4 overflow-y-auto">
          {step === 'what' && <WhatStep />}
          {step === 'plot' && <PlotStep />}
          {step === 'intent' && <IntentStep />}
          {step === 'review' && <ReviewStep />}
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between h-15 shrink-0 px-4 border-t border-t-ui-border">
        <div className="text-ui-fg-secondary text-xs/4">
          {selected.length} of {CHARACTERISTICS.length} selected · about {estimateSeconds(selected.length)} s
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={back} className="h-9 flex items-center px-3.5 rounded-lg text-ui-icon text-[13px]/4 cursor-pointer hover:bg-ui-track">
            Back
          </button>
          {index < CONFIG_STEPS.length - 1 && (
            <button type="button" onClick={next} className={BUTTON_WHITE}>
              Next
            </button>
          )}
          <button
            type="button"
            disabled={selected.length === 0}
            onClick={generateReport}
            className="h-9 flex items-center px-4.5 rounded-lg gap-1.5 bg-ui-fg font-medium text-white text-[13px]/4 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
          >
            Generate report
          </button>
        </div>
      </div>
    </section>
  )
}

function IntentStep() {
  const intent = useApp((s) => s.analysis.intent)
  return (
    <>
      <StepTitle title="What do you want to build?" subtitle="Results are explained for this kind of building." />
      <div role="radiogroup" aria-label="Building intent" className="flex flex-wrap gap-2.5">
        {INTENTS.map((it) => {
          const on = it.id === intent
          return (
            <button
              key={it.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => useApp.getState().setIntent(it.id)}
              className={`w-50 flex flex-col p-3 rounded-[10px] gap-1.25 shrink-0 text-left cursor-pointer ${on ? RING_ON : RING_OFF}`}
            >
              <span className={`font-semibold text-xs/4 ${on ? 'text-black' : 'text-ui-fg-muted'}`}>{it.title}</span>
              <span className={`text-[11px]/3.5 ${on ? 'text-ui-fg-secondary' : 'text-ui-fg-muted'}`}>{it.description}</span>
            </button>
          )
        })}
      </div>
    </>
  )
}

function ReviewStep() {
  const intent = useApp((s) => s.analysis.intent)
  const selected = useApp((s) => s.analysis.selected)
  const intentTitle = INTENTS.find((i) => i.id === intent)?.title ?? '—'
  return (
    <>
      <StepTitle title="Review" subtitle="Check your choices, then generate the report." />
      <div className="flex flex-col rounded-[10px] overflow-clip bg-white">
        <Row label="Building intent" value={intentTitle} />
        <Row label="Characteristics" value={`${selected.length} selected`} />
        <Row label="Estimated time" value={`about ${estimateSeconds(selected.length)} s`} last />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {selected.map((id) => (
          <span key={id} className="py-0.5 px-1.5 rounded-[5px] bg-ui-track font-medium text-black text-[11px]/4">
            {charById(id).title}
          </span>
        ))}
      </div>
    </>
  )
}

function WhatStep() {
  const selected = useApp((s) => s.analysis.selected)
  const toggle = useApp((s) => s.toggleCharacteristic)
  return (
    <>
      <StepTitle title="What should we analyse?" subtitle="Pick what matters for building on this plot. Every result shows its official source." />
      <div className="flex flex-wrap gap-2.5">
        {CHARACTERISTICS.map((c) => (
          <CharacteristicCard key={c.id} c={c} on={selected.includes(c.id)} onToggle={() => toggle(c.id)} />
        ))}
      </div>
    </>
  )
}

function CharacteristicCard({ c, on, onToggle }: { c: Characteristic; on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      onClick={onToggle}
      className={`w-50 flex flex-col p-3 rounded-[10px] gap-1.25 shrink-0 text-left cursor-pointer ${on ? RING_ON : RING_OFF}`}
    >
      <span className="flex w-full justify-between">
        <CharIcon id={c.id} color={on ? '#1A1A1A' : '#8C8C8C'} />
        {on ? <span className="rounded-sm shrink-0 bg-ui-fg size-4" /> : <span className="rounded-sm shrink-0 border-[1.5px] border-[#BDBDBD] size-4" />}
      </span>
      <span className={`font-semibold text-xs/4 ${on ? 'text-black' : 'text-ui-fg-muted'}`}>{c.title}</span>
      <span className={`text-[11px]/3.5 ${on ? 'text-ui-fg-secondary' : 'text-ui-fg-muted'}`}>{c.description}</span>
      <span className={`text-[10px]/3 ${on ? 'text-ui-fg-muted' : 'text-[#ABABAB]'}`}>{c.source}</span>
    </button>
  )
}

function PlotStep() {
  const vertices = useApp((s) => s.analysis.vertices)
  const stats = plotStats(vertices)
  const redraw = () => {
    useApp.setState((s) => ({ analysis: { ...s.analysis, stage: null } }))
    useApp.getState().startDrawing()
  }
  return (
    <>
      <StepTitle title="Your plot" subtitle="The outline you drew on the map. Redraw it if it doesn't match the land." />
      <div className="flex flex-col p-3 rounded-lg gap-2 bg-white">
        <div className="font-semibold text-black text-[11px]/3.5">Plot 1</div>
        <div className="flex gap-6">
          {(
            [
              ['Area', stats ? formatArea(stats.area) : '—'],
              ['Perimeter', stats ? formatLength(stats.perimeter) : '—'],
              ['Corners', String(vertices.length)],
              ['Location', 'Vallvidrera'],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="flex flex-col gap-0.5">
              <div className="text-ui-fg-muted text-[11px]/3.5">{label}</div>
              <div className="font-medium text-black text-[13px]/4">{value}</div>
            </div>
          ))}
        </div>
      </div>
      <div>
        <button type="button" onClick={redraw} className={BUTTON_WHITE}>
          Redraw plot
        </button>
      </div>
    </>
  )
}

function StepTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="tracking-[-0.01em] font-semibold text-black text-xl/6">{title}</h3>
      <p className="text-ui-fg-secondary text-xs/4.5">{subtitle}</p>
    </div>
  )
}

function Row({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <div className={`flex justify-between py-2.5 px-3 ${last ? '' : 'border-b border-b-[#F0F0F0]'}`}>
      <div className="text-ui-fg-secondary text-xs/4">{label}</div>
      <div className="font-medium text-black text-xs/4">{value}</div>
    </div>
  )
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <div className="relative group">
      <button type="button" aria-label={label} onClick={onClick} className="flex -m-1 p-1 rounded-[5px] cursor-pointer hover:bg-ui-track">
        {children}
      </button>
      <Tooltip label={label} side="bottom" align="end" />
    </div>
  )
}
