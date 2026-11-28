import { useApp } from '../../store'
import { formatArea, formatLength, plotStats } from '../../data/analysis'
import { ACTIVE_TILE, FLOAT } from '../ui'
import { CloseIcon, PlotOutlineIcon, TickIcon } from './icons'

/** Board 1 · Define plot (top-right card while drawing). */
export function DefinePlotCard() {
  const vertices = useApp((s) => s.analysis.vertices)
  const closed = useApp((s) => s.analysis.closed)
  const mode = useApp((s) => s.toolModes.draw)
  const { finishPlot, exitAnalysis, setToolMode } = useApp.getState()
  const stats = plotStats(vertices)
  const canFinish = vertices.length >= 3

  const hint =
    mode === 'parcel'
      ? 'Cadastral parcel selection is not available yet. Switch back to Draw plot to outline the land.'
      : vertices.length === 0
        ? 'Click on the map to outline the land you want to analyse. Click the first point to close it.'
        : closed
          ? 'Plot closed. Press Backspace to edit the last corner, or finish the plot.'
          : 'Click on the map to outline the land you want to analyse. Click the first point to close it.'

  return (
    <section
      aria-label="Define your plot"
      className={`[font-synthesis:none] fixed z-40 right-3 top-18 w-85 flex flex-col p-4 rounded-[13px] gap-3.5 antialiased text-xs/4 ${FLOAT}`}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <PlotOutlineIcon />
          <h2 className="font-semibold text-black text-[13px]/4">Define your plot</h2>
        </div>
        <button type="button" aria-label="Close" onClick={exitAnalysis} className="-m-1 p-1 rounded-[5px] cursor-pointer hover:bg-ui-track">
          <CloseIcon />
        </button>
      </div>

      <p className="text-ui-fg-secondary text-xs/4.25">{hint}</p>

      <div role="radiogroup" aria-label="Plot source" className="flex p-0.5 rounded-lg bg-ui-track">
        {(
          [
            ['polygon', 'Draw plot'],
            ['parcel', 'Cadastral parcel'],
          ] as const
        ).map(([id, label]) => {
          const on = mode === id
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setToolMode('draw', id)}
              className={`flex items-center justify-center h-7.5 grow basis-0 rounded-md gap-1.5 cursor-pointer ${on ? ACTIVE_TILE : ''}`}
            >
              {on && <TickIcon />}
              <span className={on ? 'font-medium text-black' : 'text-ui-fg-muted'}>{label}</span>
            </button>
          )
        })}
      </div>

      <div className="flex flex-col p-3 rounded-lg gap-2 bg-white">
        <div className="font-semibold text-black text-[11px]/3.5">Plot 1</div>
        <div className="flex gap-6">
          <Stat label="Area" value={stats ? formatArea(stats.area) : '—'} />
          <Stat label="Perimeter" value={stats ? formatLength(stats.perimeter) : '—'} />
          {/* Mock: the demo area. A reverse geocoder would name the drawn plot's place. */}
          <Stat label="Location" value="Vallvidrera" />
        </div>
      </div>

      <button
        type="button"
        disabled={!canFinish}
        onClick={finishPlot}
        className="h-9 flex items-center justify-center rounded-lg shrink-0 bg-ui-fg font-medium text-white text-[13px]/4 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
      >
        Finish plot
      </button>
    </section>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="text-ui-fg-muted text-[11px]/3.5">{label}</div>
      <div className="font-medium text-black text-[13px]/4">{value}</div>
    </div>
  )
}
