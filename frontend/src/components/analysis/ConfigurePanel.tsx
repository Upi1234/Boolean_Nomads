import { useEffect, useState, type ReactNode } from 'react'
import { CONFIG_STEPS, currentPlotName, useApp, type ConfigStep } from '../../store'
import { fetchCriteriaDefaults } from '../../lib/api'
import {
  CHARACTERISTICS,
  criterionValue,
  criteriaErrors,
  dealbreakersOf,
  fmtCriterion as fmtValue,
  FLOORS,
  FOOTPRINT_MAX,
  FOOTPRINT_MIN,
  FOOTPRINT_STEP,
  INTENTS,
  charById,
  formatDrawnArea,
  formatLength,
  formatLngLat,
  plotStats,
  type Characteristic,
  type CharacteristicId,
  type CriteriaDefaults,
  type CriterionDef,
  type IntentId,
} from '../../data/analysis'
import { ACTIVE_TILE, FLOAT, Tooltip } from '../ui'
import { CharIcon, CloseIcon, TickIcon } from './icons'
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
  const team = useApp((s) => s.analysis.criteria)
  const { setConfigStep, exitAnalysis, generateReport } = useApp.getState()
  const index = CONFIG_STEPS.findIndex((s) => s.id === step)
  const isReview = step === 'review'
  const defaults = useCriteriaDefaults(intent)

  // Footprint is optional, and the criteria start at the house type's defaults. Review completes
  // itself once the steps before it are done.
  const what = selected.length > 0
  const intentDone = !!intent && !!floors
  const criteriaOk = !defaults.data || Object.keys(criteriaErrors(defaults.data, team, selected)).length === 0
  const done: Record<ConfigStep, boolean> = {
    plot: true,
    what,
    intent: intentDone,
    criteria: !!intent && criteriaOk,
    review: what && intentDone && criteriaOk,
  }
  const ready = what && intentDone && criteriaOk
  // Names the first thing still missing.
  const hint = !what
    ? 'Choose what to analyse'
    : !intent
      ? 'Choose the house type'
      : !floors
        ? 'Choose the number of floors'
        : 'Fix the criteria marked in red'

  const back = () => {
    if (index === 0) useApp.setState((s) => ({ tool: 'draw', analysis: { ...s.analysis, stage: 'drawing' } }))
    else setConfigStep(CONFIG_STEPS[index - 1].id)
  }
  const next = () => setConfigStep(CONFIG_STEPS[Math.min(index + 1, CONFIG_STEPS.length - 1)].id)

  return (
    // 480px wide, fixed height (600px at most) so the footer buttons stay put between steps. Sits
    // 12px below the top-right card (top 12 + 48 + 12).
    // Height cap: the viewport minus the tab bar minus 120px, and never lower than 72px above the
    // container's bottom, so it can't reach the bottom toolbar (12px inset + 48px tall + 12px gap).
    // `100%` is the area below the tab bar: App makes that box the containing block.
    <section
      aria-label="Plot analysis"
      className={`[font-synthesis:none] fixed z-40 right-3 top-18 w-120 h-[min(600px,calc(100vh-40px-120px),calc(100%-72px-72px))] flex flex-col rounded-[13px] overflow-clip antialiased text-xs/4 ${FLOAT}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between h-11 shrink-0 pr-3.5 pl-4 border-b border-b-ui-border">
        <div className="flex items-center gap-2.5">
          <DrawPlotIcon size={18} strokeWidth={1.5} color="#1A1A1A" />
          <h2 className="font-semibold text-black text-sm/4.5">Plot analysis</h2>
        </div>
        <div className="flex items-center gap-4">
          <IconButton label="Close" onClick={exitAnalysis}>
            <CloseIcon />
          </IconButton>
        </div>
      </div>

      {/* Below 1280px the steps become a horizontal stepper above the content. */}
      {/* Fixed panel height (above): the steps scroll inside, so Back / Next never move. */}
      <div className="flex flex-col xl:flex-row grow min-h-0">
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
          {step === 'criteria' && <CriteriaStep defaults={defaults} />}
          {step === 'review' && <ReviewStep defaults={defaults.data} />}
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between h-13 shrink-0 px-4 border-t border-t-ui-border">
        <div className="text-ui-fg-secondary text-xs/4">
          {selected.length === 0
            ? '0 selected'
            : `${selected.length} of ${CHARACTERISTICS.length} selected · under a minute`}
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
                    {hint}
                  </span>
                  <Tooltip label={hint} align="end" />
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

/* ---------- Criteria (the team's own thresholds and deal-breakers) ---------- */

type DefaultsState = { data: CriteriaDefaults | null; error: string | null; retry: () => void }

/** The house type's default criteria from the backend (cached per house type). */
function useCriteriaDefaults(intent: IntentId | null): DefaultsState {
  const [state, setState] = useState<{ intent: IntentId; data: CriteriaDefaults | null; error: string | null } | null>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!intent) return
    let live = true
    fetchCriteriaDefaults(intent)
      .then((data) => live && setState({ intent, data, error: null }))
      .catch((e: unknown) => live && setState({ intent, data: null, error: e instanceof Error ? e.message : 'Could not load the criteria' }))
    return () => {
      live = false
    }
  }, [intent, tick])
  const mine = state && state.intent === intent ? state : null
  return { data: mine?.data ?? null, error: mine?.error ?? null, retry: () => setTick((t) => t + 1) }
}

const CRITERIA_SUBTITLE =
  "Your team's own thresholds for good, look at and red flag, and which results are deal-breakers. They are not planning or legal rules."

function CriteriaStep({ defaults }: { defaults: DefaultsState }) {
  const intent = useApp((s) => s.analysis.intent)
  const selected = useApp((s) => s.analysis.selected)
  const team = useApp((s) => s.analysis.criteria)
  const { setConfigStep, resetCriteria } = useApp.getState()
  const intentTitle = INTENTS.find((i) => i.id === intent)?.title
  const d = defaults.data
  const changed = Object.keys(team.thresholds).length > 0 || team.dealbreakers !== null

  if (!intent) {
    return (
      <>
        <StepTitle title="Criteria" subtitle={CRITERIA_SUBTITLE} />
        <p className="text-ui-fg-secondary text-xs/4">The criteria start from defaults for the house type. Choose one first.</p>
        <div>
          <button type="button" onClick={() => setConfigStep('intent')} className={BUTTON_WHITE}>
            Choose the house type
          </button>
        </div>
      </>
    )
  }
  if (!d) {
    return (
      <>
        <StepTitle title="Criteria" subtitle={CRITERIA_SUBTITLE} />
        {defaults.error ? (
          <>
            <p role="alert" className="py-1.5 px-2 rounded-md bg-[#FDF1CF] text-[#7A5600] text-[11px]/3.5">
              {defaults.error}
            </p>
            <div>
              <button type="button" onClick={defaults.retry} className={BUTTON_WHITE}>
                Try again
              </button>
            </div>
          </>
        ) : (
          <p className="text-ui-fg-muted text-xs/4">Loading the default criteria…</p>
        )}
      </>
    )
  }

  const errors = criteriaErrors(d, team, selected)
  const breakers = dealbreakersOf(team, d)
  const ids = CHARACTERISTICS.map((c) => c.id).filter((id) => selected.includes(id))
  return (
    <>
      <StepTitle
        title="Criteria"
        subtitle={`${CRITERIA_SUBTITLE} Prefilled for ${intentTitle?.toLowerCase() ?? 'this house type'}.`}
        action={
          changed ? (
            <button type="button" onClick={resetCriteria} className="shrink-0 font-medium text-ui-fg-secondary text-xs/4 cursor-pointer hover:text-black">
              Reset to defaults
            </button>
          ) : undefined
        }
      />
      {ids.length === 0 ? (
        <p className="text-ui-fg-muted text-xs/4">Pick what to analyse first: the criteria are shown for each ticked characteristic.</p>
      ) : (
        ids.map((id) => (
          <CriteriaCard key={id} id={id} defs={d.thresholds.filter((t) => t.characteristic === id)} errors={errors} defaults={d} breakers={breakers} />
        ))
      )}
    </>
  )
}

/** Shown in place of thresholds for the characteristics judged without numbers. */
const NO_THRESHOLDS: Partial<Record<CharacteristicId, string>> = {
  water: 'No open data: ask the town hall or the water company, then record the answer in the result’s details. No data until then.',
  land: 'Not judged: land cover is shown for information and never gives a pass or a red flag.',
}

function CriteriaCard({
  id,
  defs,
  errors,
  defaults,
  breakers,
}: {
  id: CharacteristicId
  defs: CriterionDef[]
  errors: Record<string, string>
  defaults: CriteriaDefaults
  breakers: CharacteristicId[]
}) {
  const team = useApp((s) => s.analysis.criteria)
  const { setThreshold, setDealbreakers } = useApp.getState()
  const c = charById(id)
  const canBreak = !defaults.notDealbreakers.includes(id)
  const on = breakers.includes(id)
  const toggle = () => {
    const next = on ? breakers.filter((x) => x !== id) : [...breakers, id]
    // Back at the default list: stored as "no change".
    const same = next.length === defaults.dealbreakers.length && next.every((x) => defaults.dealbreakers.includes(x))
    setDealbreakers(same ? null : next)
  }
  return (
    <div className="flex flex-col rounded-[10px] shrink-0 bg-white">
      <div className="flex items-center justify-between gap-3 pt-2.5 pb-2 px-3">
        <div className="flex items-center gap-1.5 min-w-0">
          <CharIcon id={id} size={14} />
          <span className="truncate font-semibold text-black text-xs/4">{c.title}</span>
        </div>
        {canBreak && (
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={`${c.title} is a deal-breaker`}
            onClick={toggle}
            className="flex items-center gap-1.5 shrink-0 cursor-pointer text-[11px]/3.5"
          >
            <span className={on ? 'font-medium text-black' : 'text-ui-fg-muted'}>Deal-breaker</span>
            <span className={`relative flex items-center w-6.5 h-4 rounded-full transition-colors ${on ? 'bg-[#1A1A1A]' : 'bg-[#D4D4D4]'}`}>
              <span className={`absolute size-3 rounded-full bg-white transition-[left] ${on ? 'left-3' : 'left-0.5'}`} />
            </span>
          </button>
        )}
      </div>
      {defs.length === 0 ? (
        <p className="pb-2.5 px-3 text-ui-fg-muted text-[11px]/3.5">{NO_THRESHOLDS[id]}</p>
      ) : (
        defs.map((def, i) => (
          <ThresholdRow
            key={def.key}
            def={def}
            value={criterionValue(def, team)}
            changed={def.key in team.thresholds && team.thresholds[def.key] !== def.default}
            error={errors[def.key]}
            last={i === defs.length - 1}
            onCommit={(v) => setThreshold(def.key, v === def.default ? null : v)}
          />
        ))
      )}
    </div>
  )
}

function ThresholdRow({
  def,
  value,
  changed,
  error,
  last,
  onCommit,
}: {
  def: CriterionDef
  value: number
  changed: boolean
  error: string | undefined
  last: boolean
  onCommit: (v: number) => void
}) {
  // What is typed; committed to the store only when it is a number in range.
  const [draft, setDraft] = useState(String(value))
  const [typingError, setTypingError] = useState<string | null>(null)
  useEffect(() => {
    setDraft(String(value))
    setTypingError(null)
  }, [value])
  const shown = typingError ?? error
  const inputId = `sv-crit-${def.key}`
  return (
    <div className={`flex flex-col gap-1 py-2 px-3 ${last ? 'pb-2.5' : 'border-b border-b-[#F0F0F0]'}`}>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={inputId} className="flex flex-col min-w-0">
          <span className="text-ui-fg-secondary text-xs/4">{def.label}</span>
          {changed && <span className="text-ui-fg-muted text-[11px]/3.5">Changed by the team · default {fmtValue(def.default, def.unit)}</span>}
        </label>
        <span className="flex items-center gap-1.5 shrink-0">
          <input
            id={inputId}
            type="number"
            inputMode="decimal"
            min={def.min}
            max={def.max}
            step={def.step}
            value={draft}
            aria-invalid={!!shown}
            aria-describedby={shown ? `${inputId}-err` : undefined}
            onChange={(e) => {
              const text = e.currentTarget.value
              setDraft(text)
              const v = Number(text)
              if (text.trim() === '' || !Number.isFinite(v)) return setTypingError('Enter a number')
              if (v < def.min || v > def.max) return setTypingError(`Between ${fmtValue(def.min, def.unit)} and ${fmtValue(def.max, def.unit)}`)
              setTypingError(null)
              onCommit(v)
            }}
            onBlur={() => {
              // A half-typed value goes back to the one in use.
              setDraft(String(value))
              setTypingError(null)
            }}
            className={`w-20 h-7 px-2 rounded-md bg-white text-right font-medium text-black text-xs/4 outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${
              shown
                ? '[box-shadow:#D64545_0px_0px_0px_1.5px]'
                : changed
                  ? '[box-shadow:#1A1A1A_0px_0px_0px_1.5px]'
                  : '[box-shadow:#E2E2E2_0px_0px_0px_1px] focus:[box-shadow:#1A1A1A_0px_0px_0px_1.5px]'
            }`}
          />
          <span className="w-3 text-ui-fg-muted text-xs/4">{def.unit}</span>
        </span>
      </div>
      {shown && (
        <span id={`${inputId}-err`} className="text-[#9B1C1C] text-[11px]/3.5">
          {shown}
        </span>
      )}
      {!shown && def.help && <span className="text-ui-fg-muted text-[11px]/3.5">{def.help}</span>}
    </div>
  )
}

function ReviewStep({ defaults }: { defaults: CriteriaDefaults | null }) {
  const vertices = useApp((s) => s.analysis.vertices)
  const selected = useApp((s) => s.analysis.selected)
  const intent = useApp((s) => s.analysis.intent)
  const floors = useApp((s) => s.analysis.floors)
  const footprint = useApp((s) => s.analysis.footprint)
  const team = useApp((s) => s.analysis.criteria)
  const stats = plotStats(vertices)
  const intentTitle = INTENTS.find((i) => i.id === intent)?.title
  const nChanged = defaults
    ? defaults.thresholds.filter((d) => selected.includes(d.characteristic) && d.key in team.thresholds && team.thresholds[d.key] !== d.default).length
    : 0
  const nErrors = defaults ? Object.keys(criteriaErrors(defaults, team, selected)).length : 0
  const breakers = defaults ? dealbreakersOf(team, defaults).filter((id) => selected.includes(id)) : []
  return (
    <>
      <StepTitle title="Review" subtitle="Check your choices, then finish and generate the report." />

      <Summary title="Plot" step="plot">
        <Row label="Area (drawn)" value={stats ? formatDrawnArea(stats.area) : '—'} />
        <Row label="Perimeter" value={stats ? formatLength(stats.perimeter) : '—'} />
        <Row label="Location" value={stats ? formatLngLat(stats.center) : '—'} last />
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

      {defaults && (
        <Summary title="Criteria (the team's own, not legal rules)" step="criteria">
          <Row
            label="Thresholds"
            value={nErrors ? `${nErrors} to fix` : nChanged ? `${nChanged} changed by the team` : `Defaults for ${intentTitle?.toLowerCase() ?? 'this house type'}`}
            muted={!nChanged && !nErrors}
          />
          <Row label="Deal-breakers" value={breakers.length ? breakers.map((id) => charById(id).title).join(', ') : 'None'} muted={!breakers.length} last />
        </Summary>
      )}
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
  const plotName = useApp(currentPlotName)
  const stats = plotStats(vertices)
  const redraw = () => {
    useApp.setState((s) => ({ analysis: { ...s.analysis, stage: null } }))
    useApp.getState().startDrawing()
  }
  return (
    <>
      <StepTitle title="Your plot" subtitle="The outline you drew on the map. Redraw it if it doesn't match the land." />
      <div className="flex flex-col p-3 rounded-lg gap-2 bg-white">
        <div className="font-semibold text-black text-[11px]/3.5">{plotName}</div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-2">
          {(
            [
              ['Area (drawn)', stats ? formatDrawnArea(stats.area) : '—'],
              ['Perimeter', stats ? formatLength(stats.perimeter) : '—'],
              ['Corners', String(vertices.length)],
              ['Location', stats ? formatLngLat(stats.center) : '—'],
            ] as const
          ).map(([label, value]) => (
            // Coordinates need the full row.
            <div key={label} className={`flex flex-col gap-0.5 ${label === 'Location' ? 'col-span-2' : ''}`}>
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
    <div className={`flex justify-between gap-3 py-2.5 px-3 ${last ? '' : 'border-b border-b-[#F0F0F0]'}`}>
      <div className="shrink-0 text-ui-fg-secondary text-xs/4">{label}</div>
      <div className={`text-right text-xs/4 ${muted ? 'text-ui-fg-muted' : 'font-medium text-black'}`}>{value}</div>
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
