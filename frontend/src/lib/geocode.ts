/**
 * Location search for all of Spain.
 *
 *  1. CartoCiudad (IGN): primary geocoder for all of Spain. Also resolves cadastral references.
 *  2. ICGC: queried in parallel. Its results go first when the search is about Catalonia.
 *  3. Photon (OSM, Spain bbox): fallback when CartoCiudad fails or finds nothing.
 *  4. Nominatim (OSM, countrycodes=es): only on Enter, as a last resort.
 *  5. Catastro OVC: cadastral references that CartoCiudad does not know.
 *
 * All of these send `Access-Control-Allow-Origin: *`, so the browser calls them directly.
 */
import { isInCatalonia, isInSpain, type BBox } from './regions'

export type SearchSource = 'cartociudad' | 'icgc' | 'osm' | 'catastro'

export const SOURCE_ATTRIBUTION: Record<SearchSource, string> = {
  cartociudad: 'Search: CartoCiudad (IGN)',
  icgc: 'ICGC',
  osm: '© OpenStreetMap contributors',
  catastro: 'Catastro (DGC)',
}

/** A place with coordinates, ready to fly to. */
export interface Place {
  key: string
  title: string
  subtitle: string
  source: SearchSource
  lng: number
  lat: number
  bbox?: BBox
  /** Zoom for a point, or the max zoom when fitting `bbox`. */
  zoom: number
}

/** A row in the suggestions list. `point` is null when CartoCiudad needs a `find` call. */
export interface Suggestion extends Omit<Place, 'lng' | 'lat'> {
  point: [number, number] | null
  muni?: string
  inCatalonia: boolean
  carto?: { q: string; type: string; id: string; portal: number | null }
}

/** The browser blocked or failed the cadastral lookup (CORS or network). */
export class CadastralUnavailableError extends Error {}

const CARTO = 'https://www.cartociudad.es/geocoder/api/geocoder'
const ICGC = 'https://eines.icgc.cat/geocodificador/autocompletar'
const PHOTON = 'https://photon.komoot.io/api/'
const NOMINATIM = 'https://nominatim.openstreetmap.org/search'
const CATASTRO =
  'https://ovc.catastro.meh.es/OVCServWeb/OVCWcfCallejero/COVCCoordenadas.svc/json/Consulta_CPMRC'

const SPAIN_BBOX_PARAM = '-18.2,27.6,4.4,43.9'
const CATALAN_PROVINCES: Record<string, string> = { '08': 'Barcelona', '17': 'Girona', '25': 'Lleida', '43': 'Tarragona' }
const MAX_RESULTS = 6
const ICGC_TIMEOUT_MS = 2500

/* ---------- Helpers ---------- */

const enc = encodeURIComponent

async function getJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res.json() as Promise<T>
}

const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError'

/** Lower-case, strip accents and punctuation, for comparing names. */
const norm = (s = '') =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const unique = (parts: (string | null | undefined)[]) =>
  parts.filter((p, i, a): p is string => !!p && a.findIndex((q) => norm(q ?? '') === norm(p)) === i).join(', ')

const SMALL_WORDS = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'i', 'en', 'a', 'les', 'dels'])

/** "CAMINO DE VALLVIDRERA" → "Camino de Vallvidrera". Mixed-case strings are left as they are. */
function tidy(s: string) {
  if (s !== s.toUpperCase()) return s
  return s
    .toLowerCase()
    .split(' ')
    .map((w, i) => (i > 0 && SMALL_WORDS.has(w) ? w : w.replace(/\p{L}/u, (c) => c.toUpperCase())))
    .join(' ')
}

/** Rough distance in metres. Fine for de-duplicating results. */
function metres([lng1, lat1]: [number, number], [lng2, lat2]: [number, number]) {
  const x = (lng2 - lng1) * Math.cos(((lat1 + lat2) / 2) * (Math.PI / 180))
  return Math.hypot(x, lat2 - lat1) * 111_320
}

/** Bounding box of every coordinate pair in a WKT geometry string. */
function wktBBox(wkt: string | null | undefined): BBox | undefined {
  if (!wkt || wkt.startsWith('POINT')) return undefined
  const box: BBox = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [, x, y] of wkt.matchAll(/(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g)) {
    const lng = +x
    const lat = +y
    box[0] = Math.min(box[0], lng)
    box[1] = Math.min(box[1], lat)
    box[2] = Math.max(box[2], lng)
    box[3] = Math.max(box[3], lat)
  }
  return Number.isFinite(box[0]) ? box : undefined
}

/**
 * Cadastral references are 14 characters (parcel) or 20 (parcel + unit + check letters).
 * Only the first 14 identify the parcel, and both services want exactly those.
 */
export function asCadastralRef(query: string): string | null {
  const s = query.replace(/[\s-]/g, '').toUpperCase()
  if (!/^[0-9A-Z]{14}$|^[0-9A-Z]{20}$/.test(s)) return null
  const digits = s.replace(/\D/g, '').length
  return digits >= 5 && /[A-Z]/.test(s) ? s.slice(0, 14) : null
}

export function toPlace(s: Suggestion, point: [number, number], bbox = s.bbox): Place {
  return { key: s.key, title: s.title, subtitle: s.subtitle, source: s.source, lng: point[0], lat: point[1], bbox, zoom: s.zoom }
}

/* ---------- CartoCiudad ---------- */

interface CartoCandidate {
  id: string
  type: string
  address: string | null
  province: string | null
  provinceCode: string | null
  comunidadAutonomaCode: string | null
  muni: string | null
  poblacion: string | null
  postalCode: string | null
  lat: number
  lng: number
  portalNumber: number | null
  refCatastral: string | null
  geom: string | null
}

const CARTO_ZOOM: Record<string, number> = {
  portal: 18,
  refcatastral: 18,
  callejero: 17,
  carretera: 15,
  poblacion: 15,
  Municipio: 13,
  provincia: 8,
  Codpost: 14,
}

function cartoSuggestion(c: CartoCandidate): Suggestion {
  const first = tidy((c.address ?? '').split(',')[0].replace(/\s*\(.*\)$/, ''))
  let title = first
  let subtitle = unique([c.muni, c.province])

  switch (c.type) {
    case 'poblacion':
      title = c.poblacion ?? first
      break
    case 'Municipio':
      title = c.muni ?? first
      subtitle = unique([c.province])
      break
    case 'provincia':
      title = c.province ?? first
      subtitle = 'Province'
      break
    case 'Codpost':
      title = c.postalCode ?? first
      subtitle = unique(['Postal code', c.muni, c.province])
      break
    case 'refcatastral':
      title = c.id
      subtitle = c.refCatastral ? tidy(c.refCatastral) : 'Cadastral reference'
      break
  }

  const point: [number, number] | null = c.lat || c.lng ? [c.lng, c.lat] : null
  const province = c.provinceCode ?? c.postalCode?.slice(0, 2) ?? ''
  return {
    key: `cartociudad:${c.type}:${c.id}`,
    title,
    subtitle,
    source: 'cartociudad',
    point,
    zoom: CARTO_ZOOM[c.type] ?? 15,
    muni: c.muni ?? undefined,
    inCatalonia: point ? isInCatalonia(...point) : c.comunidadAutonomaCode === '09' || province in CATALAN_PROVINCES,
    carto: { q: c.address ?? '', type: c.type, id: c.id, portal: c.portalNumber },
  }
}

async function cartoCandidates(q: string, signal: AbortSignal): Promise<Suggestion[]> {
  const list = await getJson<CartoCandidate[]>(`${CARTO}/candidates?q=${enc(q)}&limit=6`, signal)
  return list.map(cartoSuggestion).filter((s) => !s.point || isInSpain(...s.point))
}

async function cartoFind(s: Suggestion, signal: AbortSignal): Promise<Place> {
  const { q, type, id, portal } = s.carto!
  let url = `${CARTO}/find?q=${enc(q)}&type=${enc(type)}&id=${enc(id)}`
  if (portal != null) url += `&portal=${portal}`
  const r = await getJson<CartoCandidate>(url, signal)
  if (!r.lat && !r.lng) throw new Error('CartoCiudad returned no coordinates')
  return toPlace(s, [r.lng, r.lat], wktBBox(r.geom))
}

/* ---------- ICGC ---------- */

interface IcgcFeature {
  geometry: { coordinates: [number, number] }
  properties: {
    layer: string
    nom: string
    municipi?: string
    id_municipi?: string
    comarca?: string
    portal?: string
    addendum?: { bbox?: string; tipus?: string }
  }
}

function icgcSuggestion(f: IcgcFeature, i: number): Suggestion {
  const p = f.properties
  const point = f.geometry.coordinates
  const province = CATALAN_PROVINCES[(p.id_municipi ?? '').padStart(6, '0').slice(0, 2)]
  const box = p.addendum?.bbox?.split(',').map(Number)
  const zoom =
    p.layer === 'address' ? 17
    : p.addendum?.tipus === 'Cap de municipi' ? 13
    : p.layer === 'topo1' ? 15
    : 16
  return {
    key: `icgc:${i}:${p.nom}:${point.join(',')}`,
    title: p.portal ? `${p.nom} ${p.portal}` : p.nom,
    subtitle: unique([p.municipi, province ?? p.comarca]),
    source: 'icgc',
    point,
    bbox: box?.length === 4 && box.every(Number.isFinite) ? (box as BBox) : undefined,
    zoom,
    muni: p.municipi,
    inCatalonia: isInCatalonia(...point),
  }
}

/**
 * ICGC answers every query with something (it matches loosely), so a result has to contain
 * every word of 3+ letters in the query. That drops matches that are only partly related.
 */
function relevantTo(q: string) {
  const words = norm(q).split(' ').filter((w) => w.length >= 3 && !/^\d+$/.test(w))
  return (s: Suggestion) => words.length > 0 && words.every((w) => norm(`${s.title} ${s.subtitle}`).includes(w))
}

async function icgcCandidates(q: string, signal: AbortSignal, near?: [number, number]): Promise<Suggestion[]> {
  const timed = AbortSignal.any([signal, AbortSignal.timeout(ICGC_TIMEOUT_MS)])
  const data = await getJson<{ features: IcgcFeature[] }>(`${ICGC}?text=${enc(q)}&size=5`, timed)
  const list = data.features.map(icgcSuggestion).filter((s) => s.inCatalonia && relevantTo(q)(s))
  // Exact name matches (the town or neighbourhood itself) go before streets named after it.
  // When several places share the name, the one nearest the current view goes first:
  // "Vallvidrera" means the Barcelona neighbourhood when you're looking at Barcelona.
  const exact = list.filter((s) => norm(s.title) === norm(q))
  if (near) exact.sort((a, b) => metres(a.point!, near) - metres(b.point!, near))
  return [...exact, ...list.filter((s) => !exact.includes(s))].slice(0, 5)
}

/* ---------- Merge ---------- */

/** Same name, and either within 50 m or (when one has no coordinates yet) the same municipality. */
function isDuplicate(a: Suggestion, b: Suggestion) {
  if (norm(a.title) !== norm(b.title)) return false
  if (a.point && b.point) return metres(a.point, b.point) < 50
  return !!a.muni && norm(a.muni) === norm(b.muni)
}

/** Keeps the first of each group of duplicates. */
const dedupe = (list: Suggestion[]) => list.filter((s, i) => !list.slice(0, i).some((t) => isDuplicate(s, t)))

/* ---------- OpenStreetMap fallbacks ---------- */

interface PhotonFeature {
  geometry: { coordinates: [number, number] }
  properties: {
    osm_id: number
    osm_type: string
    type?: string
    name?: string
    street?: string
    housenumber?: string
    city?: string
    district?: string
    county?: string
    state?: string
    /** [minLon, maxLat, maxLon, minLat] */
    extent?: [number, number, number, number]
  }
}

const OSM_ZOOM: Record<string, number> = { house: 18, street: 17, city: 13, town: 14, village: 15, county: 9, state: 7 }

async function photon(q: string, signal: AbortSignal): Promise<Suggestion[]> {
  const data = await getJson<{ features: PhotonFeature[] }>(
    `${PHOTON}?q=${enc(q)}&limit=5&bbox=${SPAIN_BBOX_PARAM}`,
    signal,
  )
  return data.features
    .filter((f) => isInSpain(...f.geometry.coordinates))
    .map((f) => {
      const p = f.properties
      const point = f.geometry.coordinates
      const street = p.street ? `${p.street}${p.housenumber ? ` ${p.housenumber}` : ''}` : undefined
      const e = p.extent
      return {
        key: `osm:${p.osm_type}${p.osm_id}`,
        title: p.name ?? street ?? q,
        subtitle: unique([p.city ?? p.district, p.county, p.state]),
        source: 'osm' as const,
        point,
        bbox: e ? ([e[0], e[3], e[2], e[1]] as BBox) : undefined,
        zoom: OSM_ZOOM[p.type ?? ''] ?? 16,
        muni: p.city,
        inCatalonia: isInCatalonia(...point),
      }
    })
}

interface NominatimResult {
  osm_type: string
  osm_id: number
  lat: string
  lon: string
  name?: string
  display_name: string
  addresstype?: string
  /** [south, north, west, east] as strings */
  boundingbox?: [string, string, string, string]
  address?: Record<string, string>
}

/** Last resort, only on Enter (Nominatim's usage policy rules out search-as-you-type). */
export async function searchOnEnter(query: string, signal: AbortSignal): Promise<Suggestion[]> {
  const list = await getJson<NominatimResult[]>(
    `${NOMINATIM}?q=${enc(query.trim())}&format=jsonv2&countrycodes=es&limit=5&addressdetails=1`,
    signal,
  )
  return list
    .map((r): Suggestion => {
      const point: [number, number] = [+r.lon, +r.lat]
      const a = r.address ?? {}
      const b = r.boundingbox?.map(Number)
      return {
        key: `osm:${r.osm_type}${r.osm_id}`,
        title: r.name || r.display_name.split(',')[0],
        subtitle: unique([a.city ?? a.town ?? a.village ?? a.municipality, a.province ?? a.state]),
        source: 'osm',
        point,
        bbox: b ? [b[2], b[0], b[3], b[1]] : undefined,
        zoom: OSM_ZOOM[r.addresstype ?? ''] ?? 16,
        inCatalonia: isInCatalonia(...point),
      }
    })
    .filter((s) => isInSpain(...s.point!))
}

/* ---------- Cadastral references ---------- */

async function cadastral(ref: string, signal: AbortSignal): Promise<Suggestion[]> {
  // CartoCiudad indexes cadastral references (14 characters) and returns coordinates directly.
  try {
    const list = await cartoCandidates(ref, signal)
    if (list.length) return list
  } catch (e) {
    if (isAbort(e)) throw e
  }

  interface CatastroCoord {
    geo: { xcen: string; ycen: string }
    ldt?: string
  }
  let coord: CatastroCoord | undefined
  try {
    const data = await getJson<{
      Consulta_CPMRCResult?: { coordenadas?: { coord?: CatastroCoord[] } }
    }>(`${CATASTRO}?SRS=EPSG:4326&RefCat=${enc(ref)}`, signal)
    coord = data.Consulta_CPMRCResult?.coordenadas?.coord?.[0]
  } catch (e) {
    if (isAbort(e)) throw e
    throw new CadastralUnavailableError('Cadastral search coming soon')
  }
  if (!coord) return []

  const point: [number, number] = [parseFloat(coord.geo.xcen), parseFloat(coord.geo.ycen)]
  if (!point.every(Number.isFinite) || !isInSpain(...point)) return []
  return [
    {
      key: `catastro:${ref}`,
      title: ref,
      subtitle: coord.ldt ? tidy(coord.ldt) : 'Cadastral reference',
      source: 'catastro',
      point,
      zoom: 18,
      inCatalonia: isInCatalonia(...point),
    },
  ]
}

/* ---------- Public API ---------- */

/**
 * Suggestions while typing. Throws when every source failed (not when they found nothing).
 * `near` (usually the map centre) breaks ties between places with the same name.
 */
export async function suggest(query: string, signal: AbortSignal, near?: [number, number]): Promise<Suggestion[]> {
  const q = query.trim()
  const ref = asCadastralRef(q)
  if (ref) return cadastral(ref, signal)

  const [carto, icgc] = await Promise.allSettled([cartoCandidates(q, signal), icgcCandidates(q, signal, near)])
  signal.throwIfAborted()
  const cartoList = carto.status === 'fulfilled' ? carto.value : []
  const icgcList = icgc.status === 'fulfilled' ? icgc.value : [] // ICGC failures are ignored

  if (cartoList.length) {
    // ICGC goes first only when the search is about Catalonia. Otherwise "Calle Mayor, Madrid"
    // would show Catalan streets named Madrid at the top.
    const merged = cartoList.some((s) => s.inCatalonia) ? [...icgcList, ...cartoList] : cartoList
    return dedupe(merged).slice(0, MAX_RESULTS)
  }
  if (icgcList.length) return icgcList

  try {
    return await photon(q, signal)
  } catch (e) {
    if (isAbort(e) || carto.status === 'rejected') throw e
    return []
  }
}

/** Coordinates for a picked suggestion (CartoCiudad towns and streets need a `find` call). */
export async function resolve(s: Suggestion, signal: AbortSignal): Promise<Place> {
  if (s.point) return toPlace(s, s.point)
  if (s.carto) return cartoFind(s, signal)
  throw new Error('Suggestion has no coordinates')
}

export { isAbort }
