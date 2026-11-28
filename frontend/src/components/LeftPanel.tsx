import type { ReactNode } from 'react'
import { useApp, type LayerId, type RailId } from '../store'
import { PLOTS } from '../data/plots'
import {
  ChevronDownIcon,
  ChevronRightIcon,
  CommentIcon,
  EyeIcon,
  EyeOffIcon,
  FloodIcon,
  PanelToggleIcon,
  PlotIcon,
  PlusIcon,
  SearchIcon,
  ShieldIcon,
  SlopeSwatch,
} from './icons'
import { ACTIVE_TILE, MOD, Tooltip } from './ui'

const TITLES: Record<RailId, string> = { plots: 'Plots', report: 'Report', layers: 'Layers', comments: 'Comments' }

/* ---------- Panel header ---------- */

function PanelHeader() {
  const setLeftOpen = useApp((s) => s.setLeftOpen)
  return (
    <div className="flex flex-col pt-3.5 pr-3 pb-3 pl-4 gap-1 border-b border-b-ui-border">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1">
          <div className="font-[550] text-ui-fg text-[13px]/4">Barcelona plots</div>
          <ChevronDownIcon strokeWidth={1.8} />
        </div>
        <div className="relative group">
          <button
            type="button"
            aria-label="Collapse panel"
            onClick={() => setLeftOpen(false)}
            className="flex items-center justify-center rounded-[5px] shrink-0 size-8 cursor-pointer hover:bg-ui-track"
          >
            <PanelToggleIcon />
          </button>
          <Tooltip label="Collapse panel" shortcut={`${MOD} \\`} side="bottom" align="end" />
        </div>
      </div>
      <div className="flex items-center gap-1.5">
        <div className="text-ui-fg-muted text-[11px]/3.5">Projects</div>
        <div className="py-px px-1.5 rounded-[5px] bg-ui-track font-medium text-ui-fg text-[11px]/4">Catalonia</div>
      </div>
    </div>
  )
}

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

/* ---------- Layers section ---------- */

const LAYER_ROWS: { id: LayerId; label: string; icon: ReactNode }[] = [
  { id: 'plot', label: 'Plot outline', icon: <PlotIcon size={16} color="#2F6BFF" /> },
  { id: 'slope', label: 'Slope', icon: <SlopeSwatch /> },
  { id: 'flood', label: 'Flood zones', icon: <FloodIcon /> },
  { id: 'constraints', label: 'Protected areas', icon: <ShieldIcon /> },
  { id: 'comments', label: 'Comments · 3', icon: <CommentIcon size={16} /> },
]

function LayersSection() {
  const layers = useApp((s) => s.layers)
  const toggleLayer = useApp((s) => s.toggleLayer)
  return (
    <div className="flex flex-col p-2">
      <div className="flex items-center h-8 px-2 shrink-0">
        <div className="font-[550] text-ui-fg text-[11px]/3.5">Map layers</div>
      </div>
      {LAYER_ROWS.map((row) => {
        const on = layers[row.id]
        return (
          <div key={row.id} className="flex items-center h-8 px-2 gap-2 shrink-0">
            <ChevronRightIcon />
            {row.icon}
            <div className={`grow basis-0 text-[11px]/3.5 ${on ? 'text-ui-fg' : 'text-ui-fg-muted'}`}>{row.label}</div>
            <button
              type="button"
              role="switch"
              aria-checked={on}
              aria-label={`${on ? 'Hide' : 'Show'} ${row.label}`}
              onClick={() => toggleLayer(row.id)}
              className="flex items-center justify-center -m-1 p-1 rounded-[3px] cursor-pointer hover:bg-ui-track"
            >
              {on ? <EyeIcon /> : <EyeOffIcon />}
            </button>
          </div>
        )
      })}
    </div>
  )
}

/* ---------- Left panel ---------- */

export function LeftPanel() {
  const activeRail = useApp((s) => s.activeRail)
  return (
    <aside
      aria-label={TITLES[activeRail]}
      className="[font-synthesis:none] w-70 h-full flex flex-col shrink-0 overflow-y-auto overflow-x-hidden bg-ui-surface border-r border-r-ui-border antialiased text-xs/4"
    >
      <PanelHeader />
      {activeRail === 'plots' ? (
        <>
          <PlotsSection />
          <LayersSection />
        </>
      ) : (
        <div className="flex flex-col p-2">
          <div className="flex items-center h-8 px-2 font-[550] text-ui-fg text-[11px]/3.5">{TITLES[activeRail]}</div>
          <div className="px-2 text-ui-fg-muted text-[11px]/3.5">Coming soon.</div>
        </div>
      )}
    </aside>
  )
}
