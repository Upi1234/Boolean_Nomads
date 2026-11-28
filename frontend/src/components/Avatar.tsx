export interface AvatarProps {
  initial: string
  bg: string
  fg: string
  /** Full name, shown as a tooltip. */
  name?: string
  /** Adds the white ring + overlap used in stacked avatar groups. */
  stacked?: boolean
  className?: string
}

export function Avatar({ initial, bg, fg, name, stacked = false, className = '' }: AvatarProps) {
  return (
    <div
      title={name}
      aria-label={name}
      className={`flex items-center justify-center rounded-full shrink-0 size-7 ${
        stacked ? 'border-2 border-white' : ''
      } ${className}`}
      style={{ backgroundColor: bg }}
    >
      <div className="font-semibold text-[11px]/3.5" style={{ color: fg }}>
        {initial}
      </div>
    </div>
  )
}

export const PEOPLE = {
  jordi: { name: 'Jordi', initial: 'J', bg: '#DCE6FF', fg: '#2F6BFF' },
  marta: { name: 'Marta', initial: 'M', bg: '#E2F3E9', fg: '#2E9E5B' },
  pere: { name: 'Pere', initial: 'P', bg: '#FBE6E6', fg: '#D64545' },
  a: { name: 'You', initial: 'A', bg: '#EEEEF0', fg: '#444444' },
} satisfies Record<string, Pick<AvatarProps, 'name' | 'initial' | 'bg' | 'fg'>>
