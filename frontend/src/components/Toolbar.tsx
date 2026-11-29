import { useEffect, type ComponentType } from 'react'
import { isTyping, useApp, type ToolId } from '../store'
import { DrawPlotIcon, SelectIcon } from './icons'
import { ACTIVE_TILE, FLOAT, Tooltip } from './ui'

type IconC = ComponentType<{ color?: string; strokeWidth?: number }>

interface ToolDef {
  id: ToolId
  label: string
  shortcut?: string
  icon: IconC
}

/** Only tools that work are shown (CLAUDE.md rule 7). Measure, Comment and Note come back once
 *  they do something on the map (docs/PLAN.md, Next). */
const TOOLS: ToolDef[] = [
  { id: 'select', label: 'Select', shortcut: 'V', icon: SelectIcon },
  { id: 'draw', label: 'Draw plot', shortcut: 'P', icon: DrawPlotIcon },
]

export function Toolbar() {
  const tool = useApp((s) => s.tool)
  const { setTool } = useApp.getState()

  // Single-key shortcuts (ignored while typing or with modifiers).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return
      const { setTool } = useApp.getState()
      switch (e.key.toLowerCase()) {
        case 'v': return setTool('select')
        // Same as clicking Draw plot: runs the analysis flow (start card first).
        case 'p': return setTool('draw')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div
      className={`fixed z-50 left-[calc(50%+var(--map-left,0px)/2)] -translate-x-1/2 transition-[left] duration-[220ms] ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none bottom-3 h-12 flex items-center p-2 rounded-[13px] gap-2 text-xs/4 ${FLOAT}`}
    >
      {/* Tool group */}
      <div role="toolbar" aria-label="Tools" className="flex items-center gap-2">
        {TOOLS.map(({ id, label, shortcut, icon: Icon }) => {
          const active = tool === id
          return (
            <div key={id} className="relative group">
              <button
                type="button"
                aria-pressed={active}
                aria-label={label}
                data-tool={id}
                onClick={() => setTool(id)}
                className={`flex items-center justify-center rounded-lg shrink-0 size-8 cursor-pointer ${
                  active ? ACTIVE_TILE : 'hover:bg-ui-track'
                }`}
              >
                <Icon strokeWidth={1.25} color={active ? 'var(--ui-fg)' : 'var(--ui-icon)'} />
              </button>
              <Tooltip label={label} shortcut={shortcut} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
