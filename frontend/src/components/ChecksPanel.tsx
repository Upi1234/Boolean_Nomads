import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { CheckRow, type CheckRowProps } from './CheckRow'
import { LayerToggleRow } from './LayerToggleRow'
import { basemapOf, useApp, type Basemap, type LayerId } from '../store'

const checks: (Omit<CheckRowProps, 'selected' | 'onSelect'> & { id: string })[] = [
  { id: 'slope', title: 'Slope', status: 'look', detail: 'Median 14% · 30% of plot over 25%', source: 'MDT02 LiDAR · CNIG' },
  { id: 'flood', title: 'Flood risk', status: 'good', detail: 'Outside 100 and 500-year zones', source: 'SNCZI · MITECO' },
  { id: 'elevation', title: 'Elevation', status: 'good', detail: '316–330 m · 14 m difference', source: 'MDT02 · CNIG' },
  { id: 'land', title: 'Land class', status: 'good', detail: 'Urban land', source: 'Municipal planning map' },
  { id: 'protected', title: 'Protected area', status: 'flag', detail: '12% of plot overlaps', source: 'Red Natura 2000 · MITECO' },
]

const layersAbove: { id: LayerId; label: string }[] = [
  { id: 'satellite', label: 'Satellite · PNOA' },
  { id: 'labels', label: 'Labels' },
  { id: 'terrain', label: '3D terrain' },
  { id: 'slope', label: 'Slope' },
]

/** Layers that show analysis results, so they only work where analysis is available. */
const ANALYSIS_LAYERS = new Set<LayerId>(['slope', 'flood', 'constraints'])

const layersBelow: { id: LayerId; label: string }[] = [
  { id: 'flood', label: 'Flood zones' },
  { id: 'constraints', label: 'Constraints' },
]

const slopeBands = [
  { color: '#7CC49A', label: '0–8%' },
  { color: '#E9D27A', label: '8–15%' },
  { color: '#EBA55E', label: '15–25%' },
  { color: '#D96B6B', label: '>25%' },
]

function OpacitySlider() {
  const value = useApp((s) => s.slopeOpacity)
  const setValue = useApp((s) => s.setSlopeOpacity)
  const trackRef = useRef<HTMLDivElement>(null)

  const setFromPointer = (clientX: number) => {
    const r = trackRef.current!.getBoundingClientRect()
    setValue(((clientX - r.left) / r.width) * 100)
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    setFromPointer(e.clientX)
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) setFromPointer(e.clientX)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 1
    const next =
      e.key === 'ArrowRight' || e.key === 'ArrowUp' ? value + step
      : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? value - step
      : e.key === 'Home' ? 0
      : e.key === 'End' ? 100
      : null
    if (next === null) return
    e.preventDefault()
    setValue(next)
  }

  return (
    <div className="flex items-center gap-2.5">
      <span className="w-11 shrink-0 text-[#6B7280] text-[11px]/3.5">Opacity</span>
      <div ref={trackRef} className="h-1 grow basis-0 rounded-xs relative bg-[#E3E5E8]">
        <div className="left-0 top-0 h-1 rounded-xs absolute bg-[#2F6BFF]" style={{ width: `${value}%` }} />
        <div
          className="-top-1.25 rounded-full absolute bg-white border-2 border-[#2F6BFF] size-3.5"
          style={{ left: `${value - 2}%` }}
        />
        {/* Invisible, larger hit area so the 4px track is easy to grab. */}
        <div
          role="slider"
          tabIndex={0}
          aria-label="Slope layer opacity"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={value}
          aria-valuetext={`${value}%`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onKeyDown={onKeyDown}
          className="absolute inset-x-0 -inset-y-2 cursor-pointer touch-none"
        />
      </div>
      <span className="text-[#6B7280] text-[11px]/3.5">{value}%</span>
    </div>
  )
}

const basemaps: { id: Basemap; label: string }[] = [
  { id: 'satellite', label: 'Satellite' },
  { id: 'map', label: 'Map' },
]

function BasemapSwitch() {
  const basemap = useApp((s) => basemapOf(s.view))
  const setBasemap = useApp((s) => s.setView)
  return (
    <div role="radiogroup" aria-label="Basemap" className="flex p-0.5 gap-0.5 rounded-lg bg-[#F2F3F5]">
      {basemaps.map((b) => {
        const active = basemap === b.id
        return (
          <button
            key={b.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setBasemap(b.id)}
            className={`grow basis-0 py-1 rounded-md text-xs/4 cursor-pointer ${
              active ? 'bg-white font-semibold text-black shadow-[0px_1px_2px_#1F23281F]' : 'text-[#6B7280]'
            }`}
          >
            {b.label}
          </button>
        )
      })}
    </div>
  )
}

export function ChecksPanel() {
  const selectedCheck = useApp((s) => s.selectedCheck)
  const selectCheck = useApp((s) => s.selectCheck)
  const layers = useApp((s) => s.layers)
  const toggleLayer = useApp((s) => s.toggleLayer)
  const available = useApp((s) => s.coverage) === 'full'
  const slopeShown = available && layers.slope

  const toggleRow = (l: { id: LayerId; label: string }) => {
    const disabled = !available && ANALYSIS_LAYERS.has(l.id)
    return (
      <LayerToggleRow
        key={l.id}
        label={l.label}
        on={layers[l.id]}
        disabled={disabled}
        title={disabled ? 'Not available in this region yet' : undefined}
        // The slope layer's settings are expanded below it while it's on.
        emphasized={l.id === 'slope' && slopeShown}
        onToggle={() => toggleLayer(l.id)}
      />
    )
  }

  return (
    <aside className="wrap-anywhere flex flex-col w-80 shrink-0 py-5 gap-6 bg-white border-r border-r-[#E3E5E8] text-xs/4 overflow-y-auto">
      {/* Site checks */}
      <section className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between pb-2 px-5">
          <h2 className="font-semibold text-black text-[15px]/4.5">Site checks</h2>
          <span className="text-[#6B7280] text-xs/4">
            {available ? `${checks.length} checks · updated 2 min ago` : 'Catalonia only'}
          </span>
        </div>
        {checks.map(({ id, ...c }) => (
          <CheckRow
            key={id}
            {...c}
            unavailable={!available}
            selected={available && id === selectedCheck}
            onSelect={() => selectCheck(id)}
          />
        ))}
      </section>

      {/* Map layers */}
      <section className="flex flex-col pt-4 gap-2.5 px-5 border-t border-t-[#E3E5E8]">
        <h2 className="pb-0.5 font-semibold text-black text-[15px]/4.5">Map layers</h2>

        <BasemapSwitch />

        {layersAbove.map(toggleRow)}

        {/* Slope legend — only while the slope layer is on */}
        {slopeShown && (
          <div className="flex flex-col py-1 gap-2">
            <div className="flex h-2 rounded-sm overflow-clip shrink-0">
              {slopeBands.map((b) => (
                <div key={b.label} className="grow basis-0" style={{ backgroundColor: b.color }} />
              ))}
            </div>
            <div className="flex justify-between">
              {slopeBands.map((b) => (
                <span key={b.label} className="text-[#6B7280] text-[11px]/3.5">
                  {b.label}
                </span>
              ))}
            </div>
            <OpacitySlider />
          </div>
        )}

        {layersBelow.map(toggleRow)}
      </section>
    </aside>
  )
}
