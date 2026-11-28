import { useEffect, type ReactNode } from 'react'
import { useApp, type ToolId } from '../store'

export interface ToolButtonProps {
  label: string
  icon: (stroke: string) => ReactNode
  active?: boolean
  /** Comment is wider (70px) than the other tools (58px). */
  wide?: boolean
  onClick?: () => void
}

const STROKE = '#1F2328'
const ACTIVE_STROKE = '#FFFFFF'

export function ToolButton({ label, icon, active = false, wide = false, onClick }: ToolButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex flex-col items-center py-1.5 rounded-lg gap-0.5 shrink-0 cursor-pointer ${
        wide ? 'w-17.5' : 'w-14.5'
      } ${active ? 'bg-[#2F6BFF]' : ''}`}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" className="inline-block shrink-0">
        {icon(active ? ACTIVE_STROKE : STROKE)}
      </svg>
      <span
        className={`text-[10px]/3 ${active ? 'font-semibold text-white' : 'text-[#444444]'}`}
      >
        {label}
      </span>
    </button>
  )
}

type ToolDef = Omit<ToolButtonProps, 'active' | 'onClick'> & { id: ToolId; key?: string }

const tools: ToolDef[] = [
  {
    id: 'select',
    key: 'v',
    label: 'Select V',
    icon: (s) => <path d="M5 3l14 8-6 2-2 6z" fill="none" stroke={s} strokeWidth="1.8" strokeLinejoin="round" />,
  },
  {
    id: 'comment',
    key: 'c',
    label: 'Comment C',
    wide: true,
    icon: (s) => <path d="M4 5h16v11H9l-5 4z" fill="none" stroke={s} strokeWidth="1.8" strokeLinejoin="round" />,
  },
  {
    id: 'note',
    key: 'n',
    label: 'Note N',
    icon: (s) => <path d="M5 4h14v11l-5 5H5z" fill="none" stroke={s} strokeWidth="1.8" strokeLinejoin="round" />,
  },
  {
    id: 'photo',
    key: 'p',
    label: 'Photo P',
    icon: (s) => (
      <>
        <path d="M4 8h3l2-2h6l2 2h3v11H4z" fill="none" stroke={s} strokeWidth="1.8" strokeLinejoin="round" />
        <circle cx="12" cy="13" r="3" fill="none" stroke={s} strokeWidth="1.8" />
      </>
    ),
  },
  {
    id: 'doc',
    key: 'd',
    label: 'Doc D',
    icon: (s) => <path d="M6 3h8l4 4v14H6z" fill="none" stroke={s} strokeWidth="1.8" strokeLinejoin="round" />,
  },
  {
    id: 'measure',
    key: 'm',
    label: 'Measure M',
    icon: (s) => (
      <>
        <path d="M3 17L17 3l4 4L7 21z" fill="none" stroke={s} strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M8 12l2 2M11 9l2 2M14 6l2 2" fill="none" stroke={s} strokeWidth="1.5" />
      </>
    ),
  },
  {
    id: 'house',
    key: 'h',
    label: 'House H',
    icon: (s) => <path d="M4 11l8-7 8 7v9H4z" fill="none" stroke={s} strokeWidth="1.8" strokeLinejoin="round" />,
  },
]

const actionsTool: ToolDef = {
  id: 'actions',
  label: 'Actions',
  icon: (s) => (
    <>
      <circle cx="11" cy="11" r="6" fill="none" stroke={s} strokeWidth="1.8" />
      <path d="M16 16l4 4" fill="none" stroke={s} strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
}

export function Toolbar({ className = '' }: { className?: string }) {
  const activeTool = useApp((s) => s.activeTool)
  const setTool = useApp((s) => s.setTool)

  // Single-key shortcuts shown in the tool labels (ignored while typing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const t = e.target as HTMLElement
      if (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return
      const tool = tools.find((x) => x.key === e.key.toLowerCase())
      if (tool) setTool(tool.id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setTool])

  const render = ({ id, key: _key, ...t }: ToolDef) => (
    <ToolButton key={id} {...t} active={activeTool === id} onClick={() => setTool(id)} />
  )

  return (
    <div
      className={`wrap-anywhere flex items-center p-1.5 rounded-[14px] gap-0.5 shadow-[0px_6px_24px_#1F23282E] bg-white text-xs/4 ${className}`}
    >
      {tools.map(render)}
      <div className="w-px h-8 shrink-0 bg-[#E3E5E8]" />
      {render(actionsTool)}
    </div>
  )
}
