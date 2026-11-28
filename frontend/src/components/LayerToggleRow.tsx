import { onActivate } from '../store'

export interface LayerToggleRowProps {
  label: string
  on: boolean
  /** Bold label — used for the layer whose settings are expanded. */
  emphasized?: boolean
  onToggle?: () => void
  /** Shown off and greyed out; clicks are ignored. */
  disabled?: boolean
  /** Tooltip, e.g. why the row is disabled. */
  title?: string
}

export function LayerToggleRow({ label, on, emphasized = false, onToggle, disabled = false, title }: LayerToggleRowProps) {
  if (disabled) {
    on = false
    onToggle = undefined
  }
  const labelColor = disabled ? 'text-[#B0B5BC]' : on ? 'text-black' : 'text-[#6B7280]'
  return (
    <div
      title={title}
      className={`flex justify-between items-center select-none ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
      onClick={onToggle}
    >
      <span className={`text-[13px]/4 ${labelColor} ${emphasized ? 'font-semibold' : ''}`}>
        {label}
      </span>
      <div
        role="switch"
        tabIndex={disabled ? -1 : 0}
        aria-checked={on}
        aria-disabled={disabled || undefined}
        aria-label={label}
        onKeyDown={onToggle && onActivate(onToggle)}
        className={`w-7 h-4 flex p-0.5 rounded-full shrink-0 ${
          on ? 'justify-end bg-[#2F6BFF]' : disabled ? 'bg-[#E9EBEE]' : 'bg-[#D5D8DD]'
        }`}
      >
        <div className="rounded-full shrink-0 bg-white size-3" />
      </div>
    </div>
  )
}
