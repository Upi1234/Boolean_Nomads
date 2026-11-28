import { useEffect, type ReactNode, type RefObject } from 'react'
import { CheckIcon } from './icons'

/** Modifier key label for shortcuts (⌘ on Apple, Ctrl elsewhere). */
export const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘' : 'Ctrl'

/** Shadow of everything that floats over the map. */
export const FLOAT_SHADOW = '[box-shadow:#0000002E_0px_0px_0.5px,#0000001A_0px_3px_8px,#0000001A_0px_1px_3px]'

/** Floating grey bar over the map (top bars, toolbar, help). */
export const FLOAT = `bg-ui-surface ${FLOAT_SHADOW}`

/** Floating white surface (menus, popovers). */
export const RAISED = `bg-ui-surface-raised ${FLOAT_SHADOW}`

/** Active tile / segment / selected row: white with a hairline shadow. */
export const ACTIVE_TILE = 'bg-ui-surface-raised shadow-ui-active'

/** Hover tooltip. Place inside a `relative group` element. */
export function Tooltip({
  label,
  shortcut,
  side = 'top',
  align = 'center',
  hidden = false,
}: {
  label: string
  shortcut?: string
  side?: 'top' | 'bottom'
  /** 'end' / 'start' align it with its button's right / left edge, for buttons near a container's edge. */
  align?: 'center' | 'start' | 'end'
  hidden?: boolean
}) {
  if (hidden) return null
  return (
    <span
      role="tooltip"
      className={`pointer-events-none absolute ${align === 'end' ? 'right-0' : align === 'start' ? 'left-0' : 'left-1/2 -translate-x-1/2'} z-50 flex items-center gap-2 whitespace-nowrap rounded-[5px] bg-ui-fg px-2 py-1 text-[11px]/3.5 font-medium text-white opacity-0 transition-opacity delay-0 group-hover:opacity-100 group-hover:delay-300 ${
        side === 'top' ? 'bottom-full mb-2' : 'top-full mt-2'
      }`}
    >
      {label}
      {shortcut && <span className="text-white/60">{shortcut}</span>}
    </span>
  )
}

/** Closes a popover on outside pointer-down or Escape. */
export function useDismiss(ref: RefObject<HTMLElement | null>, open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Handled: window-level Escape listeners (e.g. the analysis flow) leave it alone.
      e.preventDefault()
      onClose()
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [ref, open, onClose])
}

export interface MenuItem {
  label: string
  shortcut?: string
  checked?: boolean
  onSelect: () => void
}

/** Small popover menu. Position it with `className`. */
export function Menu({ items, className = '', label }: { items: MenuItem[]; className?: string; label: string }) {
  return (
    <div role="menu" aria-label={label} className={`absolute z-50 min-w-44 rounded-lg p-1 ${RAISED} ${className}`}>
      {items.map((it) => (
        <button
          key={it.label}
          type="button"
          role="menuitemradio"
          aria-checked={!!it.checked}
          onClick={it.onSelect}
          className="flex w-full items-center gap-2 h-8 px-2 rounded-[5px] text-left text-[11px]/3.5 text-ui-fg cursor-pointer hover:bg-ui-track"
        >
          <span className="flex w-3 shrink-0 justify-center">{it.checked && <CheckIcon />}</span>
          <span className="grow">{it.label}</span>
          {it.shortcut && <span className="text-ui-fg-muted">{it.shortcut}</span>}
        </button>
      ))}
    </div>
  )
}

/** Plain children wrapper for menus that aren't item lists. */
export function Popover({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`absolute z-50 rounded-lg ${RAISED} ${className}`}>{children}</div>
}
