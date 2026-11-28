import { onActivate } from '../store'

export type CheckStatus = 'look' | 'good' | 'flag'

export interface CheckRowProps {
  title: string
  status: CheckStatus
  detail: string
  source: string
  selected?: boolean
  onSelect?: () => void
  /** Outside the analysis area: greyed out, with the status replaced by a notice. */
  unavailable?: boolean
}

const STATUS: Record<CheckStatus, { label: string; dot: string; text: string }> = {
  look: { label: 'Look at', dot: '#E3A008', text: '#7A5600' },
  good: { label: 'Good', dot: '#2E9E5B', text: '#2E9E5B' },
  flag: { label: 'Red flag', dot: '#D64545', text: '#D64545' },
}

export function CheckRow({ title, status, detail, source, selected = false, onSelect, unavailable = false }: CheckRowProps) {
  const s = STATUS[status]

  if (unavailable) {
    return (
      <div aria-disabled="true" className="flex py-2.5 gap-3 pr-5 pl-5.75 select-none">
        <div className="w-4 shrink-0 flex justify-center pt-1">
          <div className="rounded-full shrink-0 size-2.5 bg-[#D5D8DD]" />
        </div>
        <div className="flex flex-col grow basis-0 gap-0.5">
          <span className="font-semibold text-[#8A9099] text-[13px]/4">{title}</span>
          <span className="text-[#8A9099] text-[13px]/4">Not available in this region yet</span>
        </div>
      </div>
    )
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={onSelect}
      onKeyDown={onSelect && onActivate(onSelect)}
      className={`flex py-2.5 gap-3 cursor-pointer ${
        selected
          ? 'px-5 bg-[#EEF3FF] border-l-[3px] border-l-[#2F6BFF]'
          : 'pr-5 pl-5.75'
      }`}
    >
      <div className="w-4 shrink-0 flex justify-center pt-1">
        <div className="rounded-full shrink-0 size-2.5" style={{ backgroundColor: s.dot }} />
      </div>
      <div className="flex flex-col grow basis-0 gap-0.5">
        <div className="flex justify-between">
          <span className="font-semibold text-black text-[13px]/4">{title}</span>
          <span className="font-semibold text-xs/4" style={{ color: s.text }}>
            {s.label}
          </span>
        </div>
        <span className="text-[#1F2328] text-[13px]/4">{detail}</span>
        <span className="text-[#6B7280] text-[11px]/3.5">{source}</span>
      </div>
    </div>
  )
}
