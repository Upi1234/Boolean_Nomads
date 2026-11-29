import type { ApiVerdict, CharacteristicId, CriteriaDefaults, IntentId, LngLat, Measurement, Results, TeamCriteria } from '../data/analysis'

/* Typed client for the backend (/api, proxied to :8000 by Vite in dev). The browser never calls
   Locatan itself: the backend holds the key, caches every answer and cites every figure. */

export interface ApiArea {
  /** The drawn outline, rounded (value in m²). Never the legal plot area. */
  drawn: Measurement
  /** The plot area the team entered (listing, deed, Catastro), if any. */
  stated: Measurement | null
  /** Set when drawn and stated differ by more than 20%. */
  note: string | null
}

export interface ApiCharts {
  slope: { classes: { label: string; pct: number; color: string }[]; n: number; source: string } | null
  elevation: { points: [number, number][]; min: number; max: number; length: number; source: string } | null
  distances: { items: { label: string; metres: number }[]; source: string } | null
}

/** What one analysis run returns. */
export interface AnalysisResult {
  projectId: string
  results: Results
  verdict: ApiVerdict
  dealbreakers: CharacteristicId[]
  area: ApiArea | null
  charts: ApiCharts | null
  /** Locatan did not answer (timeout, rate limit): "No data" then means "try again". */
  error: string | null
}

export class ApiError extends Error {}

/** The backend did not answer (stopped, restarting, or a proxy in between): said for users, not developers. */
const UNREACHABLE = "Couldn't reach the analysis server. Try again in a minute (Re-run analysis on the plot)."

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, { ...init, headers: { 'Content-Type': 'application/json', ...init?.headers } })
  } catch {
    throw new ApiError(UNREACHABLE)
  }
  if (!res.ok) {
    let detail: string | null = null
    try {
      const body = await res.json()
      if (typeof body?.detail === 'string') detail = body.detail
      else if (Array.isArray(body?.detail)) detail = body.detail.map((d: { msg?: string }) => d.msg).join('; ')
    } catch {
      /* not JSON: a proxy or gateway answered, not the backend */
    }
    // The backend explains its own errors (e.g. Locatan not answering); a bare 502–504 is the dev
    // proxy or a gateway saying the backend is down.
    if (!detail && res.status >= 502 && res.status <= 504) detail = UNREACHABLE
    throw new ApiError(detail ?? `The analysis server answered ${res.status} ${res.statusText}`)
  }
  return res.json() as Promise<T>
}

/** Backend intent for the house type (the backend falls back to "house" without one). */
const intentFor = (intent: IntentId | null) => intent ?? 'single-family'

const defaultsCache = new Map<IntentId, Promise<CriteriaDefaults>>()

/** Every threshold with its default for this house type (cached; a failure is asked again). */
export function fetchCriteriaDefaults(intent: IntentId): Promise<CriteriaDefaults> {
  let p = defaultsCache.get(intent)
  if (!p) {
    p = call<CriteriaDefaults>(`/criteria/defaults?intent=${encodeURIComponent(intent)}`)
    p.catch(() => defaultsCache.delete(intent))
    defaultsCache.set(intent, p)
  }
  return p
}

/**
 * One full run: a backend project for the drawn outline, the team's criteria, then every
 * selected card in one call. About 2 Locatan calls for a new plot, none for one already
 * analysed (the backend caches).
 */
export async function analysePlot(
  name: string,
  vertices: LngLat[],
  ids: CharacteristicId[],
  intent: IntentId | null,
  criteria: TeamCriteria | null,
): Promise<AnalysisResult> {
  const project = await call<{ id: string }>('/projects', { method: 'POST', body: JSON.stringify({ name, vertices }) })
  const pid = encodeURIComponent(project.id)
  if (criteria) {
    await call(`/projects/${pid}/criteria`, {
      method: 'PUT',
      body: JSON.stringify({ intent: intentFor(intent), thresholds: criteria.thresholds, dealbreakers: criteria.dealbreakers }),
    })
  }
  const out = await call<Omit<AnalysisResult, 'projectId'>>(`/projects/${pid}/results`, {
    method: 'POST',
    body: JSON.stringify({ ids, intent: intentFor(intent) }),
  })
  return { ...out, charts: out.charts ?? null, projectId: project.id }
}
