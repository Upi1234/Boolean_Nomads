import { useEffect, useId, useRef, useState } from 'react'
import { useApp } from '../../store'
import { FLOAT } from '../ui'
import { StartIllustration } from './StartIllustration'

/* ---------- Timings (ms) ---------- */

/** Card entrance: opacity 0, translateY(-8px), scale(0.98) → rest. Keyframes in index.css. */
const CARD_IN_MS = 300
/** Card exit: the reverse. */
const CARD_OUT_MS = 180

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Closes the card and returns focus to the toolbar button that opened it (Draw plot or Analyse). */
const closeAndRefocus = () => {
  const { tool, closeStart } = useApp.getState()
  closeStart()
  document.querySelector<HTMLElement>(`[data-tool="${tool}"]`)?.focus()
}

/**
 * Board 0 · Start analysis (Paper "Smart valley · Analysis flow").
 * Mounted while analysis.stage === 'start', and kept for CARD_OUT_MS after, for the exit.
 */
export function StartAnalysisCard() {
  const open = useApp((s) => s.analysis.stage === 'start')
  // `session` re-keys the card on each open, so the illustration replays.
  const [p, setP] = useState({ open, rendered: open, session: 0 })
  if (open !== p.open) setP({ open, rendered: open || p.rendered, session: open ? p.session + 1 : p.session })

  useEffect(() => {
    if (open || !p.rendered) return
    const t = window.setTimeout(() => setP((s) => ({ ...s, rendered: false })), prefersReducedMotion() ? 0 : CARD_OUT_MS)
    return () => window.clearTimeout(t)
  }, [open, p.rendered])

  if (!p.rendered) return null
  return <Card key={p.session} closing={!open} />
}

function Card({ closing }: { closing: boolean }) {
  const titleId = useId()
  const drawRef = useRef<HTMLButtonElement>(null)
  const { chooseStart } = useApp.getState()

  // Focus "Draw plot" on open.
  useEffect(() => {
    drawRef.current?.focus({ preventScroll: true })
  }, [])

  // Escape closes (the card isn't modal, so listen on the window).
  useEffect(() => {
    if (closing) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      closeAndRefocus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closing])

  const reduced = prefersReducedMotion()
  const animation = reduced
    ? undefined
    : closing
      ? `sv-card-out ${CARD_OUT_MS}ms ease-in both`
      : `sv-card-in ${CARD_IN_MS}ms ease-out both`

  return (
    <section
      role="dialog"
      aria-labelledby={titleId}
      inert={closing}
      style={{ animation, transformOrigin: 'top right' }}
      className={`[font-synthesis:none] fixed z-40 right-3 top-18 w-90 flex flex-col rounded-[13px] overflow-clip antialiased text-xs/4 ${FLOAT}`}
    >
      <div className="flex items-center justify-between pt-3.5 pr-3.5 pb-2.5 pl-4">
        <svg width="20" height="20" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" className="inline-block shrink-0" aria-hidden>
          <path d="M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3" fill="none" stroke="#1A1A1A" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M12 7.5l1.2 3.3 3.3 1.2-3.3 1.2L12 16.5l-1.2-3.3L7.5 12l3.3-1.2z" fill="none" stroke="#1A1A1A" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
        <button type="button" aria-label="Close" onClick={closeAndRefocus} className="-m-1 p-1 rounded-[5px] cursor-pointer hover:bg-ui-track">
          <svg width="16" height="16" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" className="block" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="#3D3D3D" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div className="pb-3 px-4">
        <h2 id={titleId} className="tracking-[-0.01em] font-semibold text-black text-[17px]/5.5">
          Analyse a plot
        </h2>
      </div>

      <StartIllustration paused={closing} />

      {/* -10px: the chips row overhangs the illustration by 10px in Paper. */}
      <div className="flex flex-col -mt-2.5 p-4 gap-3.5">
        <p className="text-ui-fg-secondary text-xs/4.5">
          Draw your plot or select a cadastral parcel to check if you can build on it: slope, flood risk, utilities, access and planning, with official
          sources.
        </p>

        <div className="flex flex-col gap-2">
          <button
            ref={drawRef}
            type="button"
            onClick={() => chooseStart('draw')}
            className="h-9.5 flex items-center justify-center rounded-lg gap-2 shrink-0 bg-ui-fg hover:bg-[#333333] cursor-pointer transition-[background-color,transform] duration-100 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" className="inline-block shrink-0" aria-hidden>
              <path d="M5 7l9-3 6 8-5 8-10-3z" fill="none" stroke="#FFFFFF" strokeWidth="1.8" strokeLinejoin="round" />
            </svg>
            <span className="font-medium text-white text-[13px]/4">Draw plot</span>
          </button>

          <button
            type="button"
            onClick={() => chooseStart('parcel')}
            className="h-9.5 flex items-center justify-center rounded-lg gap-2 shrink-0 [box-shadow:#0000001F_0px_0px_0px_0.5px,#00000014_0px_1px_2px] bg-white hover:bg-[#F7F7F7] cursor-pointer transition-[background-color,transform] duration-100 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" className="inline-block shrink-0" aria-hidden>
              <rect x="3.5" y="3.5" width="17" height="17" rx="2" fill="none" stroke="#1A1A1A" strokeWidth="1.6" />
              <path d="M3.5 12h17M12 3.5v17" fill="none" stroke="#1A1A1A" strokeWidth="1.6" />
            </svg>
            <span className="font-medium text-black text-[13px]/4">Select cadastral parcel</span>
          </button>
        </div>

        <p className="text-ui-fg-muted text-[11px]/3.5">Full analysis available in Catalonia · about 20 seconds</p>
      </div>
    </section>
  )
}
