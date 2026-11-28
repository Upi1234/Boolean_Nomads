import type { ComponentType } from 'react'
import { useApp, type RailId } from '../store'
import { ACTIVE_TILE } from './ui'
import { CommentIcon, LayersIcon, LogoIcon, PlotIcon, ReportIcon, SettingsIcon } from './icons'

type IconC = ComponentType<{ size?: number; color?: string }>

const ITEMS: { id: RailId; label: string; icon: IconC }[] = [
  { id: 'plots', label: 'Plots', icon: PlotIcon },
  { id: 'report', label: 'Report', icon: ReportIcon },
  { id: 'layers', label: 'Layers', icon: LayersIcon },
  { id: 'comments', label: 'Comments', icon: CommentIcon },
]

function RailItem({ label, icon: Icon, active, onClick }: { label: string; icon: IconC; active?: boolean; onClick?: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className="group flex flex-col items-center py-1 gap-1 cursor-pointer"
    >
      <span
        className={`w-10 h-8 flex items-center justify-center rounded-lg shrink-0 ${
          active ? ACTIVE_TILE : 'group-hover:bg-ui-track'
        }`}
      >
        <Icon size={20} color={active ? 'var(--ui-fg)' : 'var(--ui-icon)'} />
      </span>
      <span className={`text-[10px]/3 ${active ? 'font-medium text-ui-fg' : 'font-[450] text-ui-fg-muted'}`}>{label}</span>
    </button>
  )
}

export function IconRail() {
  const activeRail = useApp((s) => s.activeRail)
  const pickRail = useApp((s) => s.pickRail)

  return (
    <nav
      aria-label="Sections"
      className="[font-synthesis:none] w-14 h-full flex flex-col items-center pt-2 pb-4 gap-1 shrink-0 bg-ui-surface border-r border-r-ui-border antialiased text-xs/4"
    >
      <div className="flex items-center justify-center rounded-lg shrink-0 bg-ui-track size-10">
        <div className="flex items-center justify-center rounded-md shrink-0 bg-ui-fg size-5.5">
          <LogoIcon size={13} />
        </div>
      </div>
      <div className="w-6 h-px shrink-0 bg-ui-border" />
      {ITEMS.map((it) => (
        <RailItem key={it.id} label={it.label} icon={it.icon} active={activeRail === it.id} onClick={() => pickRail(it.id)} />
      ))}
      <div className="grow basis-0" />
      <RailItem label="Settings" icon={SettingsIcon} />
    </nav>
  )
}
