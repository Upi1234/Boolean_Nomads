import { onActivate } from '../store'

export interface LayerToggleRowProps {
  label: string
  on: boolean
  /** Bold label — used for the layer whose settings are expanded. */
  emphasized?: boolean
  onToggle?: () => void
}

export function LayerToggleRow({ label, on, emphasized = false, onToggle }: LayerToggleRowProps) {
  const labelColor = on ? 'text-black' : 'text-[#6B7280]'
  return (
    <div className="flex justify-between items-center cursor-pointer select-none" onClick={onToggle}>
      <span className={`text-[13px]/4 ${labelColor} ${emphasized ? 'font-semibold' : ''}`}>
        {label}
      </span>
      <div
        role="switch"
        tabIndex={0}
        aria-checked={on}
        aria-label={label}
        onKeyDown={onToggle && onActivate(onToggle)}
        className={`w-7 h-4 flex p-0.5 rounded-full shrink-0 ${
          on ? 'justify-end bg-[#2F6BFF]' : 'bg-[#D5D8DD]'
        }`}
      >
        <div className="rounded-full shrink-0 bg-white size-3" />
      </div>
    </div>
  )
}
