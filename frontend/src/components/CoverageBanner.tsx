import { useApp } from '../store'

/** Shown when the map is outside Catalonia, where land analysis isn't available yet. */
export function CoverageBanner({ className = '' }: { className?: string }) {
  const coverage = useApp((s) => s.coverage)
  if (coverage === 'full') return null
  return (
    <div
      role="status"
      className={`flex items-start py-2 px-3 gap-2 rounded-xl bg-white/95 shadow-[0px_2px_12px_#1F232833] text-[#1F2328] text-xs/4 ${className}`}
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" className="shrink-0 mt-px">
        <circle cx="7" cy="7" r="6" stroke="#6B7280" strokeWidth="1.3" />
        <path d="M7 6.2v3.6" stroke="#6B7280" strokeWidth="1.4" strokeLinecap="round" />
        <circle cx="7" cy="4.2" r="0.85" fill="#6B7280" />
      </svg>
      <p>
        <span className="font-semibold">Land analysis is available in Catalonia for now.</span> You can still explore
        the map and leave comments here.
      </p>
    </div>
  )
}
