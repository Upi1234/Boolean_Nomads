import type { ReactNode } from 'react'
import { CONFIG_STEPS, useApp, type ConfigStep } from '../../store'
import {
  CHARACTERISTICS,
  FLOORS,
  FOOTPRINT_MAX,
  FOOTPRINT_MIN,
  FOOTPRINT_STEP,
  INTENTS,
  charById,
  estimateSeconds,
  formatArea,
  formatLength,
  plotStats,
  type Characteristic,
} from '../../data/analysis'
import { ACTIVE_TILE, FLOAT, Tooltip } from '../ui'
import { CharIcon, CloseIcon, HelpCircleIcon, RefreshIcon, TickIcon } from './icons'
import { DrawPlotIcon } from '../icons'

/** Unselected card: 1px #E2E2E2 ring on #FAFAFA. */
const RING_OFF = '[box-shadow:#E2E2E2_0px_0px_0px_1px] bg-[#FAFAFA]'
const BUTTON_WHITE = 'h-9 flex items-center px-3.5 rounded-lg [box-shadow:#0000001F_0px_0px_0px_0.5px,#00000014_0px_1px_2px] bg-white font-medium text-black text-[13px]/4 cursor-pointer'

/** Board 2 · Configure analysis (480px panel, right). */
export function ConfigurePanel() {
  const step = useApp((s) => s.analysis.configStep)
  const selected = useApp((s) => s.analysis.selected)
  const intent = useApp((s) => s.analysis.intent)
  const floors = useApp((s) => s.analysis.floors)
  const { setConfigStep, exitAnalysis, resetCharacteristics, generateReport } = useApp.getState()
  const index = CONFIG_STEPS.findIndex((s) => s.id === step)
  const isReview = step === 'review'

  // Footprint is optional. Review completes itself once the steps before it are done.
  const what = selected.length > 0
  const intentDone = !!intent && !!floors
  const done: Record<ConfigStep, boolean> = { plot: true, what, intent: intentDone, review: what && intentDone }
  const ready = what && intentDone

  const back = () => {
    if (index === 0) useApp.setState((s) => ({ tool: 'draw', analysis: { ...s.analysis, stage: 'drawing' } }))
    else setConfigStep(CONFIG_STEPS[index - 1].id)
  }
  const next = () => setConfigStep(CONFIG_STEPS[Math.min(index + 1, CONFIG_STEPS.length - 1)].id)

  return (
    // 480px wide, height fits its content. Sits 12px below the top-right card (top 12 + 48 + 12).
    // Max height: the viewport minus the tab bar minus 120px, and never lower than 72px above the
    // container's bottom, so it can't reach the bottom toolbar (12px inset + 48px tall + 12px gap).
    // `100%` is the area below the tab bar: App makes that box the containing block.
    <section
      aria-label="Plot analysis"
      className={`[font-synthesis:none] fixed z-40 right-3 top-18 w-120 max-h-[min(calc(100vh-40px-120px),calc(100%-72px-72px))] flex flex-col rounded-[13px] overflow-clip antialiased text-xs/4 ${FLOAT}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between h-11 shrink-0 pr-3.5 pl-4 border-b border-b-ui-border">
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

      {/* Below 1280px the steps become a horizontal stepper above the content. */}
      <div className="flex flex-col xl:flex-row min-h-0">
        {/* Steps */}
        <nav
          aria-label="Steps"
          className="shrink-0 flex overflow-x-auto py-1.5 px-2 gap-0.5 border-b border-b-ui-border xl:w-35 xl:flex-col xl:overflow-visible xl:py-2 xl:border-b-0 xl:border-r xl:border-r-ui-border"
        >
          {CONFIG_STEPS.map((s) => {
            const active = s.id === step
            return (
              <button
                key={s.id}
                type="button"
                aria-current={active ? 'step' : undefined}
                onClick={() => setConfigStep(s.id)}
                className={`flex items-center h-8 px-2 rounded-lg gap-2 shrink-0 whitespace-nowrap text-left cursor-pointer ${active ? ACTIVE_TILE : 'hover:bg-ui-track'}`}
              >
                {done[s.id] ? (
                  <span aria-label="Completed" className="flex items-center justify-center rounded-full shrink-0 bg-[#2E9E5B] size-4">
                    <TickIcon size={9} color="#FFFFFF" strokeWidth={3} />
                  </span>
                ) : (
                  <span className="rounded-full shrink-0 border-[1.5px] border-[#BDBDBD] size-4" />
                )}
                <span className={`text-xs/4 ${active ? 'font-semibold text-black' : done[s.id] ? 'text-black' : 'text-ui-fg-muted'}`}>{s.label}</span>
              </button>
            )
          })}
        </nav>

        {/* Step content */}
        <div className="flex flex-col min-w-0 min-h-0 grow xl:basis-0 p-4 gap-3 overflow-y-auto">
          {step === 'what' && <WhatStep />}
          {step === 'plot' && <PlotStep />}
          {step === 'intent' && <IntentStep />}
          {step === 'review' && <ReviewStep />}
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between h-13 shrink-0 px-4 border-t border-t-ui-border">
        <div className="text-ui-fg-secondary text-xs/4">
          {selected.length === 0
            ? '0 selected'
            : `${selected.length} of ${CHARACTERISTICS.length} selected · about ${estimateSeconds(selected.length)} s`}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={back} className="h-9 flex items-center px-3.5 rounded-lg text-ui-icon text-[13px]/4 cursor-pointer hover:bg-ui-track">
            Back
          </button>
          {!isReview ? (
            <button type="button" onClick={next} className={BUTTON_WHITE}>
              Next
            </button>
          ) : (
            <div className="relative group">
              <button
                type="button"
                disabled={!ready}
                aria-describedby={ready ? undefined : 'sv-generate-hint'}
                onClick={generateReport}
                className="h-9 flex items-center px-4.5 rounded-lg gap-1.5 bg-[#1A1A1A] font-medium text-white text-[13px]/4 cursor-pointer hover:bg-[#333333] disabled:cursor-not-allowed disabled:bg-[#D4D4D4] disabled:text-[#8C8C8C]"
              >
                Finish &amp; generate
              </button>
              {!ready && (
                <>
                  <span id="sv-generate-hint" className="sr-only">
                    Choose what to analyse and the building intent
                  </span>
                  <Tooltip label="Choose what to analyse and the building intent" align="end" />
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function IntentStep() {
  const intent = useApp((s) => s.analysis.intent)
  const floors = useApp((s) => s.analysis.floors)
  const footprint = useApp((s) => s.analysis.footprint)
  const { setIntent, setFloors, setFootprint } = useApp.getState()
  return (
    <>
      <StepTitle title="What do you want to build?" subtitle="Results are explained for this kind of building." />

      <Field label="House type">
        <div role="radiogroup" aria-label="House type" className="grid grid-cols-3 gap-2">
          {INTENTS.map((it) => {
            const on = it.id === intent
            return (
              <button
                key={it.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setIntent(it.id)}
                className={`flex flex-col p-2.5 rounded-lg gap-1 min-w-0 text-left cursor-pointer ${
                  on ? '[box-shadow:#1A1A1A_0px_0px_0px_1.5px] bg-white' : `${RING_OFF} hover:[box-shadow:#BDBDBD_0px_0px_0px_1px]`
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <span className={`grow font-semibold text-xs/4 ${on ? 'text-black' : 'text-ui-fg-secondary'}`}>{it.title}</span>
                  {on && (
                    <span className="flex items-center justify-center rounded-full shrink-0 bg-[#1A1A1A] size-3.5">
                      <TickIcon size={8} color="#FFFFFF" strokeWidth={3} />
                    </span>
                  )}
                </span>
                <span className="text-ui-fg-muted text-[11px]/3.5">{it.description}</span>
              </button>
            )
          })}
        </div>
      </Field>

      <Field label="Floors">
        <div role="radiogroup" aria-label="Floors" className="flex p-0.5 rounded-lg bg-ui-track">
          {FLOORS.map((n) => {
            const on = n === floors
            return (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setFloors(n)}
                className={`flex items-center justify-center h-7.5 grow basis-0 rounded-md cursor-pointer ${on ? ACTIVE_TILE : ''}`}
              >
                <span className={on ? 'font-medium text-black' : 'text-ui-fg-muted'}>{n}</span>
              </button>
            )
          })}
        </div>
      </Field>

      <Field label="Approximate footprint" hint="Optional" value={footprint ? `${footprint} m²` : 'Choose a size'} valueMuted={!footprint}>
        <input
          type="range"
          aria-label="Approximate footprint in square metres"
          aria-valuetext={footprint ? `${footprint} square metres` : 'Not chosen'}
          min={FOOTPRINT_MIN}
          max={FOOTPRINT_MAX}
          step={FOOTPRINT_STEP}
          value={footprint ?? FOOTPRINT_MIN}
          onChange={(e) => setFootprint(Number(e.currentTarget.value))}
          // A click on the empty slider's resting point doesn't change its value: still pick it.
          onPointerUp={(e) => footprint === null && setFootprint(Number(e.currentTarget.value))}
          className={`w-full h-4 cursor-pointer accent-[#1A1A1A] ${footprint === null ? 'opacity-45' : ''}`}
        />
        <div className="flex justify-between text-ui-fg-muted text-[11px]/3.5">
          <span>{FOOTPRINT_MIN} m²</span>
          <span>{FOOTPRINT_MAX} m²</span>
        </div>
      </Field>
    </>
  )
}

function Field({
  label,
  hint,
  value,
  valueMuted = false,
  children,
}: {
  label: string
  hint?: string
  value?: string
  valueMuted?: boolean
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <div className="font-semibold text-black text-xs/4">
          {label}
          {hint && <span className="ml-1.5 font-normal text-ui-fg-muted">{hint}</span>}
        </div>
        {value && <div className={`text-xs/4 ${valueMuted ? 'text-ui-fg-muted' : 'font-medium text-black'}`}>{value}</div>}
      </div>
      {children}
    </div>
  )
}

function ReviewStep() {
  const vertices = useApp((s) => s.analysis.vertices)
  const selected = useApp((s) => s.analysis.selected)
  const intent = useApp((s) => s.analysis.intent)
  const floors = useApp((s) => s.analysis.floors)
  const footprint = useApp((s) => s.analysis.footprint)
  const stats = plotStats(vertices)
  const intentTitle = INTENTS.find((i) => i.id === intent)?.title
  return (
    <>
      <StepTitle title="Review" subtitle="Check your choices, then finish and generate the report." />

      <Summary title="Plot" step="plot">
        <Row label="Area" value={stats ? formatArea(stats.area) : '—'} />
        <Row label="Perimeter" value={stats ? formatLength(stats.perimeter) : '—'} />
        <Row label="Location" value="Vallvidrera" last />
      </Summary>

      <Summary title="What to analyse" step="what">
        {selected.length === 0 ? (
          <div className="py-2.5 px-3 text-ui-fg-muted text-xs/4">Nothing selected yet</div>
        ) : (
          <div className="flex flex-wrap py-2.5 px-3 gap-1.5">
            {selected.map((id) => (
              <span key={id} className="py-0.5 px-1.5 rounded-[5px] bg-ui-track font-medium text-black text-[11px]/4">
                {charById(id).title}
              </span>
            ))}
          </div>
        )}
      </Summary>

      <Summary title="Building intent" step="intent">
        <Row label="House type" value={intentTitle ?? 'Not chosen'} muted={!intentTitle} />
        <Row label="Floors" value={floors ? String(floors) : 'Not chosen'} muted={!floors} />
        <Row label="Approximate footprint" value={footprint ? `${footprint} m²` : 'Not set'} muted={!footprint} last />
      </Summary>
    </>
  )
}

function Summary({ title, step, children }: { title: string; step: ConfigStep; children: ReactNode }) {
  return (
    <div className="flex flex-col rounded-[10px] overflow-clip bg-white">
      <div className="flex items-center justify-between pt-2.5 px-3">
        <div className="font-semibold text-black text-[11px]/3.5">{title}</div>
        <button
          type="button"
          onClick={() => useApp.getState().setConfigStep(step)}
          className="font-medium text-ui-fg-secondary text-xs/4 underline-offset-2 cursor-pointer hover:text-black hover:underline"
        >
          Edit
        </button>
      </div>
      {children}
    </div>
  )
}

function WhatStep() {
  const selected = useApp((s) => s.analysis.selected)
  const { toggleCharacteristic: toggle, setCharacteristics } = useApp.getState()
  const allOn = selected.length === CHARACTERISTICS.length
  const textButton = 'font-medium text-ui-fg-secondary text-xs/4 cursor-pointer hover:text-black'
  return (
    <>
      <StepTitle
        title="What should we analyse?"
        subtitle="Pick what matters for building on this plot. Every result shows its official source."
        action={
          <div className="flex items-center gap-2.5 shrink-0">
            {!allOn && (
              <button type="button" onClick={() => setCharacteristics(CHARACTERISTICS.map((c) => c.id))} className={textButton}>
                Select all
              </button>
            )}
            {selected.length > 0 && (
              <button type="button" onClick={() => setCharacteristics([])} className={textButton}>
                Clear
              </button>
            )}
          </div>
        }
      />
      <div className="grid grid-cols-2 gap-2">
        {CHARACTERISTICS.map((c, i) => (
          <CharacteristicCard key={c.id} c={c} on={selected.includes(c.id)} onToggle={() => toggle(c.id)} tooltipAlign={i % 2 ? 'end' : 'start'} />
        ))}
      </div>
    </>
  )
}

/** Unselected: white, 1px #E2E2E2 ring (#BDBDBD on hover). Selected: white, 1.5px ink ring.
 *  Rings are box-shadows so selecting never shifts the layout. Source shows on hover. */
function CharacteristicCard({ c, on, onToggle, tooltipAlign }: { c: Characteristic; on: boolean; onToggle: () => void; tooltipAlign: 'start' | 'end' }) {
  return (
    <div className="relative group min-w-0">
      <button
        type="button"
        role="checkbox"
        aria-checked={on}
        onClick={onToggle}
        className={`w-full h-16 flex flex-col justify-center p-2.5 rounded-lg gap-1.5 bg-white text-left cursor-pointer ${
          on ? '[box-shadow:#1A1A1A_0px_0px_0px_1.5px]' : '[box-shadow:#E2E2E2_0px_0px_0px_1px] hover:[box-shadow:#BDBDBD_0px_0px_0px_1px]'
        }`}
      >
        <span className="flex w-full items-center gap-1.5">
          <CharIcon id={c.id} size={16} color={on ? '#1A1A1A' : '#8C8C8C'} />
          <span className="min-w-0 grow truncate font-semibold text-black text-xs/4">{c.title}</span>
          {on ? (
            <span className="flex items-center justify-center rounded-[3px] shrink-0 bg-[#1A1A1A] size-3.5">
              <TickIcon size={9} color="#FFFFFF" strokeWidth={3} />
            </span>
          ) : (
            <span className="rounded-[3px] shrink-0 border-[1.5px] border-[#BDBDBD] size-3.5" />
          )}
        </span>
        <span className="w-full truncate text-ui-fg-muted text-[11px]/3.5">{c.description}</span>
        <span className="sr-only">Source: {c.source}</span>
      </button>
      <Tooltip label={`${c.title} · ${c.source}`} align={tooltipAlign} />
    </div>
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

function StepTitle({ title, subtitle, action }: { title: string; subtitle: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold text-black text-base/5">{title}</h3>
        {action}
      </div>
      <p className="text-ui-fg-secondary text-xs/4">{subtitle}</p>
    </div>
  )
}

function Row({ label, value, last = false, muted = false }: { label: string; value: string; last?: boolean; muted?: boolean }) {
  return (
    <div className={`flex justify-between py-2.5 px-3 ${last ? '' : 'border-b border-b-[#F0F0F0]'}`}>
      <div className="text-ui-fg-secondary text-xs/4">{label}</div>
      <div className={`text-xs/4 ${muted ? 'text-ui-fg-muted' : 'font-medium text-black'}`}>{value}</div>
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
