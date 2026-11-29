import { useApp, type View } from '../store'

const LABEL: Record<View, string> = { map: 'Map', satellite: 'Satellite' }

/** Same tile servers as the basemaps in MapView. */
function tileUrl(view: View, z: number, x: number, y: number) {
  return view === 'satellite'
    ? `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`
    : `https://tile.openstreetmap.org/${z}/${x}/${y}.png`
}

/** Slippy-map tile that contains [lng, lat] at zoom z. */
function tileAt([lng, lat]: [number, number], z: number) {
  const n = 2 ** z
  const rad = (lat * Math.PI) / 180
  const x = Math.floor(((lng + 180) / 360) * n)
  const y = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n)
  return { x: Math.min(Math.max(x, 0), n - 1), y: Math.min(Math.max(y, 0), n - 1) }
}

/**
 * Bottom-right corner tile that previews the other basemap at the current location;
 * clicking it switches the map to that view.
 */
export function BasemapSwitcher() {
  const view = useApp((s) => s.view)
  const center = useApp((s) => s.mapCenter)
  const zoom = useApp((s) => s.mapZoom)
  const next: View = view === 'map' ? 'satellite' : 'map'
  // One zoom level out, so the small preview shows a bit more context.
  const z = Math.min(Math.max(Math.round(zoom) - 1, 1), 18)
  const { x, y } = tileAt(center, z)

  return (
    <button
      type="button"
      aria-label={`Switch to ${LABEL[next]} view`}
      title={`Switch to ${LABEL[next]} view`}
      onClick={() => useApp.getState().setView(next)}
      className="[font-synthesis:none] fixed z-30 right-3 bottom-3 size-[72px] rounded-[13px] overflow-hidden border-2 border-white shadow-[0_2px_8px_rgba(0,0,0,0.25)] bg-[#E5E7EB] cursor-pointer group antialiased"
    >
      <img
        src={tileUrl(next, z, x, y)}
        alt=""
        draggable={false}
        className="absolute inset-0 size-full object-cover transition-transform duration-200 group-hover:scale-110"
      />
      <span className="absolute inset-x-0 bottom-0 pt-4 pb-1 text-center text-[11px]/4 font-semibold text-white bg-linear-to-t from-black/70 to-transparent">
        {LABEL[next]}
      </span>
    </button>
  )
}
