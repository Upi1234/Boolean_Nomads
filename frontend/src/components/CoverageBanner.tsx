import { useApp } from '../store'
import { FLOAT } from './ui'

/** Shown after a search lands outside Catalonia, where land analysis isn't available yet. */
export function CoverageBanner() {
  const coverage = useApp((s) => s.coverage)
  if (coverage === 'full') return null
  return (
    <div
      role="status"
      className={`[font-synthesis:none] fixed z-30 top-[18px] left-[calc(50%+var(--map-left,0px)/2)] -translate-x-1/2 transition-[left] duration-[220ms] ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none flex items-center h-9 px-3 gap-2 rounded-[13px] antialiased text-ui-fg text-xs/4 whitespace-nowrap ${FLOAT}`}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="shrink-0">
        <circle cx="12" cy="12" r="8" stroke="var(--ui-icon)" strokeWidth="1.5" />
        <path d="M12 11v5" stroke="var(--ui-icon)" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="12" cy="8" r="0.9" fill="var(--ui-icon)" />
      </svg>
      <p>
        <span className="font-semibold">Full data is available in Catalonia.</span>{' '}
        <span className="text-ui-fg-secondary">Elsewhere some checks may come back No data.</span>
      </p>
    </div>
  )
}
