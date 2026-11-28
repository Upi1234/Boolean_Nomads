import { useEffect, useState } from 'react'
import { Avatar, PEOPLE } from './Avatar'
import { useApp } from '../store'

const collaborators = [PEOPLE.jordi, PEOPLE.marta, PEOPLE.pere, PEOPLE.a]

export function TopBar() {
  const [copied, setCopied] = useState(false)
  const available = useApp((s) => s.coverage) === 'full'

  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(t)
  }, [copied])

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
    } catch {
      /* clipboard unavailable (e.g. insecure context) — ignore */
    }
  }

  return (
    <header className="wrap-anywhere flex items-center justify-between h-14 shrink-0 px-5 bg-white border-b border-b-[#E3E5E8] text-xs/4">
      {/* Logo + breadcrumb */}
      <div className="flex items-center gap-3.5">
        <div className="flex items-center justify-center rounded-lg shrink-0 bg-[#1F2328] size-7">
          <svg width="16" height="16" viewBox="0 0 16 16" className="inline-block shrink-0">
            <path
              d="M2 12 L6 6 L9 9 L14 3"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <nav className="flex items-center gap-2">
          <span className="text-[#6B7280] text-[13px]/4">Pipeline</span>
          <span className="text-[#C4C8CE] text-[13px]/4">/</span>
          <span className="font-semibold text-black text-sm/4.5">
            Plot 08 · Vallvidrera, Barcelona
          </span>
        </nav>
      </div>

      {/* Verdict chip (neutral grey outside the analysis area) */}
      {available ? (
        <div className="flex items-center py-1.5 px-3 rounded-full gap-2 bg-[#FDF4DC] border border-[#F1D68A]">
          <div className="rounded-full shrink-0 bg-[#E3A008] size-2" />
          <span className="font-semibold text-[#7A5600] text-[13px]/4">Buildable with conditions</span>
        </div>
      ) : (
        <div className="flex items-center py-1.5 px-3 rounded-full gap-2 bg-[#F2F3F5] border border-[#E3E5E8]">
          <div className="rounded-full shrink-0 bg-[#9CA3AF] size-2" />
          <span className="font-semibold text-[#6B7280] text-[13px]/4">Analysis not available</span>
        </div>
      )}

      {/* Collaborators + share */}
      <div className="flex items-center gap-3.5">
        <div className="flex items-center">
          {collaborators.map((p, i) => (
            <Avatar key={p.initial} {...p} stacked className={i > 0 ? '-ml-2' : ''} />
          ))}
        </div>
        <button
          type="button"
          onClick={share}
          aria-live="polite"
          className="py-2 px-4 rounded-lg bg-[#2F6BFF] font-semibold text-white text-[13px]/4 cursor-pointer"
        >
          {copied ? 'Copied' : 'Share'}
        </button>
      </div>
    </header>
  )
}
