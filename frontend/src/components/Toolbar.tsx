import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react'
import { isTyping, useApp, type ToolId, type ToolModes } from '../store'
import {
  CaretIcon,
  CommentIcon,
  DrawPlotIcon,
  MeasureIcon,
  NoteIcon,
  SelectIcon,
} from './icons'
import { ACTIVE_TILE, FLOAT, Menu, Tooltip, useDismiss, type MenuItem } from './ui'

type IconC = ComponentType<{ color?: string; strokeWidth?: number }>
type MenuTool = keyof ToolModes

interface ToolDef {
  id: ToolId
  label: string
  shortcut?: string
  icon: IconC
}

const TOOLS: ToolDef[] = [
  { id: 'select', label: 'Select', shortcut: 'V', icon: SelectIcon },
  { id: 'draw', label: 'Draw plot', shortcut: 'P', icon: DrawPlotIcon },
  { id: 'measure', label: 'Measure', shortcut: 'M', icon: MeasureIcon },
  { id: 'comment', label: 'Comment', shortcut: 'C', icon: CommentIcon },
  { id: 'note', label: 'Note', shortcut: 'N', icon: NoteIcon },
]

/** Chevron menus: each option sets the tool and its sub-mode. */
const MENUS: { [K in MenuTool]: { mode: ToolModes[K]; label: string; shortcut?: string }[] } = {
  select: [
    { mode: 'select', label: 'Select', shortcut: 'V' },
    { mode: 'hand', label: 'Hand', shortcut: 'H' },
  ],
  measure: [
    { mode: 'distance', label: 'Distance' },
    { mode: 'area', label: 'Area' },
    { mode: 'elevation', label: 'Elevation profile' },
  ],
}

const hasMenu = (id: ToolId): id is MenuTool => id in MENUS

export function Toolbar() {
  const tool = useApp((s) => s.tool)
  const toolModes = useApp((s) => s.toolModes)
  const { setTool, setToolMode } = useApp.getState()
  const [openMenu, setOpenMenu] = useState<MenuTool | null>(null)
  const ref = useRef<HTMLDivElement>(null)

  const close = useCallback(() => setOpenMenu(null), [])

  useDismiss(ref, openMenu !== null, close)

  // Single-key shortcuts (ignored while typing or with modifiers).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return
      const { setTool, setToolMode } = useApp.getState()
      switch (e.key.toLowerCase()) {
        case 'v': return setToolMode('select', 'select')
        case 'h': return setToolMode('select', 'hand')
        // Same as clicking Draw plot: runs the analysis flow (start card first).
        case 'p': return setTool('draw')
        case 'm': return setTool('measure')
        case 'c': return setTool('comment')
        case 'n': return setTool('note')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const menuItems = (id: MenuTool): MenuItem[] =>
    MENUS[id].map((o) => ({
      label: o.label,
      shortcut: o.shortcut,
      checked: tool === id && toolModes[id] === o.mode,
      onSelect: () => {
        setToolMode(id, o.mode as never)
        close()
      },
    }))

  return (
    <div
      ref={ref}
      className={`fixed z-50 left-[calc(50%+var(--map-left,0px)/2)] -translate-x-1/2 transition-[left] duration-[220ms] ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none bottom-3 h-12 flex items-center p-2 rounded-[13px] gap-2 text-xs/4 ${FLOAT}`}
    >
      {/* Tool group */}
      <div role="toolbar" aria-label="Tools" className="flex items-center gap-2">
        {TOOLS.map(({ id, label, shortcut, icon: Icon }) => {
          const active = tool === id
          const button = (
            <div className="relative group">
              <button
                type="button"
                aria-pressed={active}
                aria-label={label}
                data-tool={id}
                onClick={() => {
                  setTool(id)
                  close()
                }}
                className={`flex items-center justify-center rounded-lg shrink-0 size-8 cursor-pointer ${
                  active ? ACTIVE_TILE : 'hover:bg-ui-track'
                }`}
              >
                <Icon strokeWidth={1.25} color={active ? 'var(--ui-fg)' : 'var(--ui-icon)'} />
              </button>
              <Tooltip label={label} shortcut={shortcut} hidden={openMenu !== null} />
            </div>
          )
          if (!hasMenu(id)) return <div key={id}>{button}</div>
          return (
            <div key={id} className="relative flex items-center">
              {button}
              <button
                type="button"
                aria-label={`${label} options`}
                aria-haspopup="menu"
                aria-expanded={openMenu === id}
                onClick={() => setOpenMenu(openMenu === id ? null : id)}
                className="w-4 h-8 flex items-center justify-center shrink-0 rounded-[5px] cursor-pointer hover:bg-ui-track"
              >
                <CaretIcon />
              </button>
              {openMenu === id && <Menu label={`${label} options`} items={menuItems(id)} className="bottom-full left-0 mb-3" />}
            </div>
          )
        })}
      </div>
    </div>
  )
}
