import { useApp } from '../store'
import { PLOTS } from '../data/plots'
import { PlusIcon, SearchIcon } from './icons'
import { ProjectHeader } from './TopLeftBar'
import { ACTIVE_TILE } from './ui'

/** Width of the left column; the map starts after it while it is open. */
export const LEFT_PANEL_W = 300

/* ---------- Plots section ---------- */

function PlotsSection() {
  const selectedPlot = useApp((s) => s.selectedPlot)
  const selectPlot = useApp((s) => s.selectPlot)
  return (
    <div className="flex flex-col pt-2 pb-2.5 px-2 border-b border-b-ui-border">
      <div className="flex items-center justify-between h-8 pl-2 shrink-0">
        <div className="font-[550] text-ui-fg text-[11px]/3.5">Plots</div>
        <div className="flex gap-0.5">
          <button type="button" aria-label="Search plots" className="flex items-center justify-center shrink-0 size-7 rounded-[5px] cursor-pointer hover:bg-ui-track">
            <SearchIcon />
          </button>
          <button type="button" aria-label="New plot" className="flex items-center justify-center shrink-0 size-7 rounded-[5px] cursor-pointer hover:bg-ui-track">
            <PlusIcon />
          </button>
        </div>
      </div>
      {PLOTS.map((p) => {
        const selected = p.id === selectedPlot
        return (
          <button
            key={p.id}
            type="button"
            aria-current={selected}
            onClick={() => selectPlot(p.id)}
            className={`flex items-center justify-between h-8 px-2 rounded-md shrink-0 text-left cursor-pointer ${
              selected ? ACTIVE_TILE : 'hover:bg-ui-track'
            }`}
          >
            <span className={`text-ui-fg text-[11px]/3.5 ${selected ? 'font-[550]' : 'font-[450]'}`}>{p.name}</span>
            <span className="rounded-full shrink-0 size-2" style={{ backgroundColor: p.status }} />
          </button>
        )
      })}
    </div>
  )
}

/* ---------- Left column ---------- */

/** Always mounted so it can slide in and out; inert (not focusable) while closed. */
export function LeftPanel({ open }: { open: boolean }) {
  return (
    <aside
      aria-label="Project panel"
      aria-hidden={!open}
      inert={!open}
      className="[font-synthesis:none] fixed z-40 inset-y-0 left-0 flex flex-col overflow-y-auto overflow-x-hidden bg-ui-surface border-r border-r-ui-border antialiased text-xs/4 transition-transform duration-200 ease-out motion-reduce:transition-none"
      style={{ width: LEFT_PANEL_W, transform: open ? 'none' : 'translateX(-100%)' }}
    >
      <div className="border-b border-b-ui-border pb-3">
        <ProjectHeader variant="column" />
      </div>
      <PlotsSection />
    </aside>
  )
}
