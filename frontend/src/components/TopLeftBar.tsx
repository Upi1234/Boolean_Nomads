import { useApp } from '../store'
import { plotById } from '../data/plots'
import { LogoIcon, PanelToggleIcon } from './icons'
import { FLOAT, MOD, Tooltip } from './ui'

/** Shown only while the left panel is closed. */
export function TopLeftBar() {
  const plotName = useApp((s) => plotById(s.selectedPlot)?.name ?? '')
  const setLeftOpen = useApp((s) => s.setLeftOpen)

  return (
    <div
      className={`[font-synthesis:none] fixed z-30 left-3 top-3 h-12 flex items-center pr-2 pl-3 rounded-[13px] gap-3 antialiased text-xs/4 ${FLOAT}`}
    >
      <div className="flex items-center justify-center rounded-md shrink-0 bg-ui-fg size-6">
        <LogoIcon />
      </div>
      <div className="tracking-[-0.005em] font-[550] text-ui-fg text-[13px]/4 whitespace-nowrap">{plotName}</div>
      <div className="py-0.5 px-1.5 rounded-[5px] bg-ui-track font-medium text-ui-fg text-[11px]/4">Catalonia</div>
      <div className="relative group">
        <button
          type="button"
          aria-label="Open panel"
          onClick={() => setLeftOpen(true)}
          className="flex items-center justify-center rounded-[5px] shrink-0 size-8 cursor-pointer hover:bg-ui-track"
        >
          <PanelToggleIcon />
        </button>
        <Tooltip label="Open panel" shortcut={`${MOD} \\`} side="bottom" />
      </div>
    </div>
  )
}
