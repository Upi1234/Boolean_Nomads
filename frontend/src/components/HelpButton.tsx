import { useCallback, useRef, useState } from 'react'
import { FLOAT, MOD, Popover, useDismiss } from './ui'

const SHORTCUTS: [string, string][] = [
  ['Select', 'V'],
  ['Hand', 'H'],
  ['Draw polygon', 'P'],
  ['Measure', 'M'],
  ['Comment', 'C'],
  ['Note', 'N'],
  ['Attach', 'A'],
  ['Toggle 3D', '3'],
  ['Toggle panel', `${MOD} \\`],
]

export function HelpButton() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useDismiss(ref, open, close)

  return (
    <div ref={ref} className="fixed z-30 right-4 bottom-4">
      <button
        type="button"
        aria-label="Help and keyboard shortcuts"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`[font-synthesis:none] flex items-center justify-center rounded-full antialiased size-8 font-[450] text-ui-fg text-sm/4.5 cursor-pointer ${FLOAT}`}
      >
        ?
      </button>
      {open && (
        <Popover className="bottom-full right-0 mb-2 w-52 p-1">
          <div className="flex items-center h-8 px-2 font-[550] text-ui-fg text-[11px]/3.5">Keyboard shortcuts</div>
          {SHORTCUTS.map(([label, key]) => (
            <div key={label} className="flex items-center justify-between h-7 px-2 text-[11px]/3.5">
              <span className="text-ui-fg">{label}</span>
              <span className="text-ui-fg-muted">{key}</span>
            </div>
          ))}
        </Popover>
      )}
    </div>
  )
}
