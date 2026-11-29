import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { KeyboardEvent } from 'react'
import type { Feature, Polygon } from 'geojson'
import type { Place, SearchSource } from './lib/geocode'
import { isInCatalonia } from './lib/regions'
import { START_CENTER } from './data/plot'
import { LEFT_PANEL_W, START_ZOOM, flyToPlace, mapHandle } from './lib/mapHandle'
import { area as turfArea, bbox } from '@turf/turf'
import {
  ANALYSIS_ORDER,
  DEFAULT_SELECTED,
  criteriaFor,
  emptyCriteria,
  plotPolygon,
  verdictLevelOf,
  type ApiVerdict,
  type CharacteristicId,
  INTENTS,
  type Floors,
  type IntentId,
  type LngLat,
  type Results,
  type TeamCriteria,
  type VerdictLevel,
} from './data/analysis'
import {
  analysePlot,
  deleteTeamValue,
  saveTeamValue,
  type AnalysisResult,
  type ApiArea,
  type ApiCharts,
  type ApiTeamValue,
  type TeamUpdate,
} from './lib/api'

/* ---------- Types ---------- */

/** Map view switch: street basemap or imagery. The map is always 2D, top-down. */
export type View = 'map' | 'satellite'
export type ToolId = 'select' | 'draw' | 'measure' | 'comment' | 'note'
/** Sub-modes picked from the toolbar's chevron menus. */
export interface ToolModes {
  select: 'select' | 'hand'
  measure: 'distance' | 'area' | 'elevation'
}
export type PersonId = 'jordi' | 'marta' | 'pere' | 'a'
export type Decision = 'go' | 'no-go' | null
/** 'full': inside Catalonia, land analysis available. 'none': elsewhere in Spain, map only. */
export type Coverage = 'full' | 'none'

export interface ThreadMessage {
  id: string
  author: string
  person: PersonId
  meta: string
  /** Plain text; `@Name` tokens are rendered as mentions. */
  body: string
  attachment?: { name: string; size: string }
}

export interface Activity {
  id: string
  dot: string
  subject: string
  text: string
}

export interface SignOff {
  label: string
  done: boolean
}

/* ---------- Analysis flow (Paper "Smart valley · Analysis flow") ---------- */

/** null = flow not running (the regular map UI). 'start' = the "Analyse a plot" intro card. */
export type AnalysisStage = 'start' | 'drawing' | 'configure' | 'generating' | 'results'
export type ConfigStep = 'plot' | 'what' | 'intent' | 'criteria' | 'review'
export const CONFIG_STEPS: { id: ConfigStep; label: string }[] = [
  { id: 'plot', label: 'Plot' },
  { id: 'what', label: 'What to analyse' },
  { id: 'intent', label: 'Building intent' },
  { id: 'criteria', label: 'Criteria' },
  { id: 'review', label: 'Review' },
]

export interface Analysis {
  stage: AnalysisStage | null
  /** Plot corners as [lng, lat], in drawing order. */
  vertices: LngLat[]
  /** The ring was closed (first point clicked, double-click or "Finish plot"). */
  closed: boolean
  configStep: ConfigStep
  selected: CharacteristicId[]
  /** Building intent: house type and floors are required, footprint (m²) is optional. */
  intent: IntentId | null
  floors: Floors | null
  footprint: number | null
  /** The team's own thresholds and deal-breakers (only what differs from the defaults). */
  criteria: TeamCriteria
  /** Generation progress: how many of `queue` have resolved. */
  queue: CharacteristicId[]
  resolved: number
  /** When the report was started (shown as HH:MM). */
  startedAt: number | null
  selectedResultId: CharacteristicId | null
  /** The selected result's map layer is shown ("Show layer" toggles it). */
  layerVisible: boolean
  /** Every result on the map at once (clicking the plot); off while one result is selected. */
  overview: boolean
  starred: CharacteristicId[]
  /** The saved plot this analysis runs on (null: a newly drawn plot, not saved yet). */
  plotId: string | null
  /** The report being generated or shown. */
  reportId: string | null
}

/** A plot that has had a report: listed in the left column's "Map contents". */
export interface SavedPlot {
  id: string
  name: string
  vertices: LngLat[]
  area: number
  /** Verdict of its latest finished report. */
  verdict: VerdictLevel | null
  createdAt: number
}

/** What the team can change in a report document. The analysis values stay read-only. */
export interface ReportEdits {
  /** null: the default title (plot name). */
  title: string | null
  intro: string
  notes: string
  /** A note under a characteristic's section. */
  charNotes: Partial<Record<CharacteristicId, string>>
  /** Characteristics left out of the PDF. */
  hidden: CharacteristicId[]
  charts: { slope: boolean; elevation: boolean; utilities: boolean }
}

export const emptyEdits = (): ReportEdits => ({
  title: null,
  intro: '',
  notes: '',
  charNotes: {},
  hidden: [],
  charts: { slope: true, elevation: true, utilities: true },
})

/** The building intent chosen in the configure step, kept with the report. */
export interface ReportIntent {
  intent: IntentId | null
  floors: Floors | null
  footprint: number | null
  /** The team's criteria for this run (absent on reports made before criteria existed). */
  criteria?: TeamCriteria
}

/** The analysis of a plot. One report per plot: re-running replaces it. */
export interface Report {
  id: string
  plotId: string
  /** Snapshot of the plot name when the report ran (renaming the plot updates it). */
  plotName: string
  vertices: LngLat[]
  queue: CharacteristicId[]
  startedAt: number
  status: 'generating' | 'done'
  intent?: ReportIntent
  /** JPEG data URL of the map around the plot, taken when the report finished. */
  snapshot?: string | null
  edits?: ReportEdits
  editedAt?: number | null
  /* From the backend (lib/api.ts). Absent while generating, and on reports made before the
     analysis was wired to real data: those show "No data", never made-up figures. */
  backendId?: string
  results?: Results
  verdict?: ApiVerdict
  area?: ApiArea | null
  charts?: ApiCharts | null
  /** What the verdict treated as deal-breakers (the team's list, or the defaults). */
  dealbreakers?: CharacteristicId[]
  /** The run failed, or Locatan did not answer: shown in place of the verdict. */
  error?: string | null
  /** A later re-run of this plot failed (why): these results are kept and shown with that note. */
  rerunError?: string | null
  /** The team's answers (water, sewer, road access, planning class), by key. Stored on the backend
   *  project too; carried into the next run of the plot. */
  teamValues?: Record<string, ApiTeamValue>
}

/** Reports whose backend request is running in this page (lost on reload, by design). */
const inFlight = new Set<string>()

/** The page is closing or reloading: the browser cancels running requests, which is not a
 *  failure to record. The next page load asks again (AnalysisFlow → runReport). */
let leaving = false
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => (leaving = true))
  window.addEventListener('pagehide', () => (leaving = true))
  window.addEventListener('pageshow', () => (leaving = false)) // back/forward cache restore
}

/** The report's verdict level for chips and dots (null until it has one). */
export const reportLevel = (r: Report | undefined): VerdictLevel | null => verdictLevelOf(r?.verdict)

export interface LeftColumn {
  open: boolean
  /** Selected report row. */
  reportId: string | null
}

/** The report document viewer (modal). */
export interface ReportViewerState {
  reportId: string
  mode: 'view' | 'edit'
}

const freshAnalysis = (): Analysis => ({
  stage: null,
  vertices: [],
  closed: false,
  configStep: 'what',
  selected: [...DEFAULT_SELECTED],
  intent: null,
  floors: null,
  footprint: null,
  criteria: emptyCriteria(),
  queue: [],
  resolved: 0,
  startedAt: null,
  selectedResultId: null,
  layerVisible: false,
  overview: false,
  starred: [],
  plotId: null,
  reportId: null,
})

/** The signed-in user (rendered with the "A" avatar). */
export const ME = { name: 'You', person: 'a' as PersonId }

/* ---------- Projects and tabs (one tab = one project) ---------- */

/** The Dashboard pseudo-tab. Every other tab id is a project id. */
export const DASHBOARD = 'dashboard'

export interface MapViewState {
  center: [number, number]
  zoom: number
}

export interface SearchPin {
  name: string
  lng: number
  lat: number
}

export interface Project {
  id: string
  name: string
  createdAt: number
  updatedAt: number
  /** The closed plot polygon, derived from `analysis.vertices`. */
  plot: Feature<Polygon> | null
  /** Stage, settings and results of the analysis flow. */
  analysis: Analysis
  /** Set once the report has finished; null before analysis. */
  verdict: VerdictLevel | null
  pins: { search: SearchPin | null; messages: ThreadMessage[]; commentOpen: boolean; resolved: boolean }
  mapView: MapViewState
  /** Last searched place name, shown on the Dashboard card. */
  location: string | null
  coverage: Coverage
  tool: ToolId
  plots: SavedPlot[]
  reports: Report[]
  /** Left column state, kept per project tab. */
  left: LeftColumn
}

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

/** Placeholder comments the first version seeded into every new browser. They were never
 *  written by a user, so they are dropped from saved projects (they printed in the PDF). */
const isSeedMessage = (m: ThreadMessage) =>
  (m.author === 'Jordi' && m.body.startsWith('Retaining wall needed here')) ||
  (m.author === 'Pere' && m.body.startsWith('Approx. €18,000'))

function makeProject(name: string, init: Partial<Project> = {}): Project {
  const now = Date.now()
  return {
    id: newId(),
    name,
    createdAt: now,
    updatedAt: now,
    plot: null,
    analysis: freshAnalysis(),
    verdict: null,
    pins: { search: null, messages: [], commentOpen: false, resolved: false },
    mapView: { center: START_CENTER, zoom: START_ZOOM },
    location: null,
    coverage: isInCatalonia(...START_CENTER) ? 'full' : 'none',
    tool: 'select',
    plots: [],
    reports: [],
    left: { open: false, reportId: null },
    ...init,
  }
}

/** Fills fields added after a project was saved to localStorage. A report finished before
 *  plots and reports were kept as lists becomes the project's first plot and report. */
function normalize(p: Project): Project {
  const analysis: Analysis = { ...freshAnalysis(), ...p.analysis }
  // Intents saved before the house-type cards (house / extension / agricultural) start empty.
  if (analysis.intent && !INTENTS.some((i) => i.id === analysis.intent)) analysis.intent = null
  const left: LeftColumn = { open: p.left?.open ?? false, reportId: p.left?.reportId ?? null }
  if (p.pins?.messages?.some(isSeedMessage)) p = { ...p, pins: { ...p.pins, messages: p.pins.messages.filter((m) => !isSeedMessage(m)) } }
  if (p.reports) return { ...p, analysis, plots: p.plots ?? [], left }
  const done = analysis.queue.length > 0 && analysis.resolved >= analysis.queue.length && analysis.vertices.length >= 3
  if (!done) return { ...p, analysis, plots: [], reports: [], left }
  const poly = plotPolygon(analysis.vertices)
  const plotId = newId()
  const plot: SavedPlot = {
    id: plotId,
    name: nextPlotName([], p.location),
    vertices: analysis.vertices,
    area: poly ? turfArea(poly) : 0,
    verdict: null, // made before real data: re-run to get a verdict
    createdAt: p.updatedAt,
  }
  const report: Report = {
    id: newId(),
    plotId,
    plotName: plot.name,
    vertices: analysis.vertices,
    queue: analysis.queue,
    startedAt: analysis.startedAt ?? p.updatedAt,
    status: 'done',
  }
  return {
    ...p,
    plots: [plot],
    reports: [report],
    left,
    analysis: { ...analysis, stage: analysis.stage === 'generating' ? 'results' : analysis.stage, plotId, reportId: report.id },
  }
}

/** Left padding the map needs for the column (0 while closed or on the Dashboard). */
export const leftInsetOf = (s: { leftOpen: boolean; activeTabId: string }) =>
  s.leftOpen && s.activeTabId !== DASHBOARD ? LEFT_PANEL_W : 0

/** "Plot 03 · Vallvidrera": numbered within the project, plus the place when known. */
function nextPlotName(plots: SavedPlot[], location: string | null) {
  const n = String(plots.length + 1).padStart(2, '0')
  return location ? `Plot ${n} · ${location}` : `Plot ${n}`
}

/** The plot being drawn or configured: its saved name, else the number it will get ("Plot 02"). */
export const currentPlotName = (s: { plots: SavedPlot[]; analysis: Analysis }) =>
  s.plots.find((p) => p.id === s.analysis.plotId)?.name ?? `Plot ${String(s.plots.length + 1).padStart(2, '0')}`

/** Latest report first. */
export const byNewest = (a: Report, b: Report) => b.startedAt - a.startedAt

/** First visit: one empty project where the map opens. No place name is assumed: the report
 *  names the place the user searched, or the plot's own coordinates. */
const SEED = makeProject('Untitled analysis')

/** The live (flat) state that belongs to the active project; swapped on every tab switch. */
function workspaceOf(p: Project) {
  return {
    analysis: p.analysis,
    searchResult: p.pins.search,
    messages: p.pins.messages,
    commentOpen: p.pins.commentOpen,
    resolved: p.pins.resolved,
    coverage: p.coverage,
    // Analyse was merged into Draw plot; Measure, Comment and Note are not built yet (rule 7).
    tool: ((p.tool as string) === 'analyse' ? 'draw' : p.tool === 'draw' ? 'draw' : 'select') as ToolId,
    mapCenter: p.mapView.center,
    mapZoom: p.mapView.zoom,
    plots: p.plots,
    reports: p.reports,
    leftOpen: p.left.open,
    selectedReportId: p.left.reportId,
    viewer: null,
    // A fresh object, so MapView jumps even when two projects share a view.
    restoreView: { ...p.mapView },
  }
}

/** Writes the live workspace back into the active project (no-op on the Dashboard). */
function saveActive(s: AppState): Partial<AppState> {
  const p = s.projects[s.activeTabId]
  if (!p) return {}
  const a = s.analysis
  const contentChanged =
    a !== p.analysis || s.searchResult !== p.pins.search || s.messages !== p.pins.messages || s.plots !== p.plots || s.reports !== p.reports
  const reported = a.queue.length > 0 && a.resolved >= a.queue.length
  const current = a.reportId ? s.reports.find((r) => r.id === a.reportId) : undefined
  const next: Project = {
    ...p,
    updatedAt: contentChanged ? Date.now() : p.updatedAt,
    plot: a.closed ? plotPolygon(a.vertices) : null,
    analysis: a,
    verdict: reported ? reportLevel(current) : null,
    pins: { search: s.searchResult, messages: s.messages, commentOpen: s.commentOpen, resolved: s.resolved },
    mapView: { center: s.mapCenter, zoom: s.mapZoom },
    location: s.searchResult?.name ?? p.location,
    coverage: s.coverage,
    tool: s.tool,
    plots: s.plots,
    reports: s.reports,
    left: { open: s.leftOpen, reportId: s.selectedReportId },
  }
  return { projects: { ...s.projects, [p.id]: next } }
}

/* ---------- Recent searches (localStorage) ---------- */

const RECENTS_KEY = 'smart-valley.recent-searches'
const MAX_RECENTS = 5

function loadRecents(): Place[] {
  try {
    const list = JSON.parse(localStorage.getItem(RECENTS_KEY) ?? '[]')
    return Array.isArray(list) ? list.slice(0, MAX_RECENTS) : []
  } catch {
    return []
  }
}

function saveRecents(list: Place[]) {
  try {
    localStorage.setItem(RECENTS_KEY, JSON.stringify(list))
  } catch {
    /* storage full or disabled: recents just won't persist */
  }
}

/* ---------- Store ---------- */

interface AppState {
  projects: Record<string, Project>
  /** Project ids, in tab order. */
  openTabIds: string[]
  /** A project id, or DASHBOARD. */
  activeTabId: string
  /** Set on tab switch; MapView jumps here. */
  restoreView: MapViewState | null

  /** Left column open (per project tab). */
  leftOpen: boolean
  selectedReportId: string | null
  /** Report document open in the viewer modal (not persisted). */
  viewer: ReportViewerState | null
  /** The active project's saved plots and reports (live copies, saved like the rest). */
  plots: SavedPlot[]
  reports: Report[]
  tool: ToolId
  toolModes: ToolModes
  view: View
  /** Selected plot row in the left column (a SavedPlot id). */
  selectedPlot: string
  commentOpen: boolean
  resolved: boolean
  messages: ThreadMessage[]
  activity: Activity[]
  signOffs: SignOff[]
  decision: Decision
  coverage: Coverage
  /** Where the search pin sits. Cleared when the user starts drawing a plot. */
  searchResult: SearchPin | null
  /** The search card is expanded (the top-left icon otherwise). */
  searchOpen: boolean
  recentSearches: Place[]
  /** Geocoders whose results have been used, for map attribution. */
  searchSources: SearchSource[]
  /** Updated when the map stops moving; biases search towards what's on screen. */
  mapCenter: [number, number]
  /** Live map zoom, for the zoom readout. */
  mapZoom: number
  analysis: Analysis

  /** Focuses a tab (opening the project's tab if needed) and swaps in its map state. */
  activate: (id: string) => void
  /** "+" / Ctrl+T: new "Untitled analysis" project at the Start analysis card. */
  newAnalysis: () => void
  /** Closes the tab; the project stays in the Dashboard. */
  closeTab: (id: string) => void
  cycleTab: (dir: 1 | -1) => void
  /** 1-based; 9 is always the last tab. */
  jumpTab: (n: number) => void
  renameProject: (id: string, name: string) => void
  duplicateProject: (id: string) => void
  deleteProject: (id: string) => void

  setLeftOpen: (open: boolean) => void
  toggleLeft: () => void
  /** Opens a report's document in the viewer (and shows the report on the map). */
  openReport: (id: string, mode?: ReportViewerState['mode']) => void
  /** A result card in the left column: shows its report on the map, the detail panel and its
   *  layer. The same card again closes it. */
  showResult: (reportId: string, id: CharacteristicId) => void
  setViewerMode: (mode: ReportViewerState['mode']) => void
  closeViewer: () => void
  /** Saves the editable parts of a report (title, notes, visibility, charts). */
  updateReportEdits: (id: string, edits: ReportEdits) => void
  setReportSnapshot: (id: string, snapshot: string | null) => void
  deleteReport: (id: string) => void
  /** Runs the analysis again on a saved plot (asks before replacing its report). */
  rerunPlot: (plotId: string) => void
  /** Opens the configure panel for a saved plot, prefilled with its last run (characteristics,
   *  building type, criteria; its team answers go with the next run), at the Criteria step. */
  editPlot: (plotId: string) => void
  /** Selects a saved plot, shows its latest report on the map and flies to it. */
  selectSavedPlot: (id: string) => void
  zoomToPlot: (id: string) => void
  renamePlot: (id: string, name: string) => void
  deletePlot: (id: string) => void
  setTool: (id: ToolId) => void
  setToolMode: <K extends keyof ToolModes>(tool: K, mode: ToolModes[K]) => void
  setView: (v: View) => void
  closeComment: () => void
  toggleResolved: () => void
  sendMessage: (body: string, attachment?: ThreadMessage['attachment']) => void
  toggleSignOff: (label: string) => void
  decide: (d: Exclude<Decision, null>) => void
  goToPlace: (place: Place) => void
  setSearchOpen: (open: boolean) => void
  clearRecentSearches: () => void
  setMapCenter: (c: [number, number]) => void
  setMapZoom: (z: number) => void

  /* Analysis flow */
  /** Start card ✕ / Escape: back to idle with the Select tool. */
  closeStart: () => void
  startDrawing: () => void
  addVertex: (p: LngLat) => void
  undoVertex: () => void
  closePlot: () => void
  finishPlot: () => void
  setConfigStep: (step: ConfigStep) => void
  toggleCharacteristic: (id: CharacteristicId) => void
  resetCharacteristics: () => void
  setCharacteristics: (ids: CharacteristicId[]) => void
  setIntent: (id: IntentId) => void
  setFloors: (floors: Floors) => void
  setFootprint: (m2: number) => void
  /** null: back to the default for the house type. */
  setThreshold: (key: string, value: number | null) => void
  /** null: back to the default list. */
  setDealbreakers: (ids: CharacteristicId[] | null) => void
  resetCriteria: () => void
  generateReport: () => void
  resolveNext: () => void
  /** Last characteristic resolved: report done, plot saved to the list. */
  finishReport: () => void
  /** The backend's answer for a report (or why there is none). */
  receiveResults: (reportId: string, out: AnalysisResult | null, error?: string) => void
  /** Saves a team answer on a finished report: its cards, verdict and charts re-run on the server
   *  (no Locatan call). Rejects with a message to show. */
  setTeamValue: (reportId: string, key: string, value: unknown, author: string, note: string | null) => Promise<void>
  /** Removes a team answer: the card goes back to Locatan's data, or No data. */
  removeTeamValue: (reportId: string, key: string) => Promise<void>
  /** Asks the backend for a generating report's results, unless a request is already running
   *  (after a page reload none is: the animation calls this again). */
  runReport: (reportId: string) => void
  backToConfigure: () => void
  selectResult: (id: CharacteristicId | null) => void
  toggleResultLayer: () => void
  /** Every result on the map at once, or back to the outline (results stage only). */
  toggleOverview: () => void
  toggleStar: (id: CharacteristicId) => void
  exitAnalysis: () => void
}

type Persisted = Pick<AppState, 'projects' | 'openTabIds' | 'activeTabId'>

let nextId = 100
const uid = () => String(nextId++)

export const useApp = create<AppState>()(
  persist(
    (set, get) => {
      const closeStartCard = () => set((s) => (s.analysis.stage === 'start' ? { analysis: { ...s.analysis, stage: null } } : {}))

      /** The backend's answer after a team value changed: the report's cards, verdict, charts and
       *  answers, wherever the report lives (the user may have switched tabs), and its plot's dot. */
      const applyTeamUpdate = (reportId: string, u: TeamUpdate) =>
        set((s) => {
          const fill = (r: Report): Report =>
            r.id !== reportId
              ? r
              : { ...r, results: u.results, verdict: u.verdict, dealbreakers: u.dealbreakers, area: u.area, charts: u.charts, teamValues: u.teamValues }
          const dot = (plots: SavedPlot[], reports: Report[]) => {
            const r = reports.find((x) => x.id === reportId)
            return r ? plots.map((p) => (p.id === r.plotId ? { ...p, verdict: reportLevel(r) } : p)) : plots
          }
          const reports = s.reports.map(fill)
          const projects = Object.fromEntries(
            Object.entries(s.projects).map(([id, p]) => {
              if (!p.reports?.some((r) => r.id === reportId)) return [id, p]
              const pr = p.reports.map(fill)
              return [id, { ...p, reports: pr, plots: dot(p.plots, pr) }]
            }),
          )
          return { reports, plots: s.reports.some((r) => r.id === reportId) ? dot(s.plots, reports) : s.plots, projects }
        })

      /** A finished report becomes what the map shows (unless another flow step is open). */
      const showReportOnMap = (r: Report) => {
        const stage = get().analysis.stage
        if (r.status !== 'done' || stage === 'generating' || stage === 'drawing' || stage === 'configure') return
        set((s) => ({
          analysis: {
            ...s.analysis,
            stage: 'results',
            vertices: r.vertices,
            closed: true,
            queue: r.queue,
            selected: r.queue,
            resolved: r.queue.length,
            startedAt: r.startedAt,
            plotId: r.plotId,
            reportId: r.id,
            selectedResultId: null,
            layerVisible: false,
            overview: false,
          },
        }))
      }

      return {
        projects: { [SEED.id]: SEED },
        openTabIds: [SEED.id],
        activeTabId: SEED.id,
        ...workspaceOf(SEED),
        restoreView: null,

        /* ---------- Tabs ---------- */

        activate: (id) => {
          const s = get()
          if (id === s.activeTabId || (id !== DASHBOARD && !s.projects[id])) return
          set(saveActive(s))
          const p = get().projects[id]
          if (!p) return set({ activeTabId: DASHBOARD, searchOpen: false })
          set((s2) => ({
            activeTabId: id,
            openTabIds: s2.openTabIds.includes(id) ? s2.openTabIds : [...s2.openTabIds, id],
            searchOpen: false,
            ...workspaceOf(p),
          }))
        },

        newAnalysis: () => {
          const s = get()
          set(saveActive(s))
          // Starts where the map currently is, at the Start analysis card.
          const p = makeProject('Untitled analysis', {
            analysis: { ...freshAnalysis(), stage: 'start' },
            mapView: { center: s.mapCenter, zoom: s.mapZoom },
            coverage: isInCatalonia(...s.mapCenter) ? 'full' : 'none',
            tool: 'draw',
          })
          set((s2) => ({
            projects: { ...s2.projects, [p.id]: p },
            openTabIds: [...s2.openTabIds, p.id],
            activeTabId: p.id,
            searchOpen: false,
            ...workspaceOf(p),
          }))
        },

        closeTab: (id) => {
          const s = get()
          const i = s.openTabIds.indexOf(id)
          if (i < 0) return
          const openTabIds = s.openTabIds.filter((x) => x !== id)
          if (s.activeTabId !== id) return set({ openTabIds })
          set({ ...saveActive(s), openTabIds })
          get().activate(openTabIds[i] ?? openTabIds[i - 1] ?? DASHBOARD)
        },

        cycleTab: (dir) => {
          const { openTabIds: ids, activeTabId } = get()
          if (!ids.length) return
          const i = ids.indexOf(activeTabId)
          const next = i < 0 ? (dir === 1 ? 0 : ids.length - 1) : (i + dir + ids.length) % ids.length
          get().activate(ids[next])
        },

        jumpTab: (n) => {
          const ids = get().openTabIds
          const id = n >= 9 ? ids[ids.length - 1] : ids[n - 1]
          if (id) get().activate(id)
        },

        renameProject: (id, name) => {
          const trimmed = name.trim()
          if (!trimmed) return
          set((s) => (s.projects[id] ? { projects: { ...s.projects, [id]: { ...s.projects[id], name: trimmed, updatedAt: Date.now() } } } : {}))
        },

        duplicateProject: (id) => {
          set(saveActive(get()))
          const src = get().projects[id]
          if (!src) return
          const now = Date.now()
          const copy: Project = { ...src, id: newId(), name: `${src.name} copy`, createdAt: now, updatedAt: now }
          set((s) => ({ projects: { ...s.projects, [copy.id]: copy } }))
        },

        deleteProject: (id) => {
          if (!get().projects[id]) return
          get().closeTab(id)
          set((s) => {
            const projects = { ...s.projects }
            delete projects[id]
            return { projects }
          })
        },

        /* ---------- Workspace ---------- */

        toolModes: { select: 'select', measure: 'distance' },
        view: 'satellite',
        selectedPlot: '',
        activity: [
          { id: '1', dot: '#2E9E5B', subject: 'Marta', text: ' added 6 site photos' },
          { id: '2', dot: '#1F2328', subject: 'Option B', text: ' · cut 180 m³ · fill 60 m³' },
        ],
        signOffs: [
          { label: 'Technical', done: true },
          { label: 'Site', done: true },
          { label: 'Cost', done: false },
        ],
        decision: null,
        searchOpen: false,
        recentSearches: loadRecents(),
        searchSources: ['cartociudad'],

        setLeftOpen: (leftOpen) => set({ leftOpen }),
        toggleLeft: () => set((s) => ({ leftOpen: !s.leftOpen })),
        openReport: (id, mode = 'view') => {
          const r = get().reports.find((x) => x.id === id)
          if (!r) return
          set({ selectedReportId: r.id, selectedPlot: r.plotId, viewer: r.status === 'done' ? { reportId: r.id, mode } : null })
          showReportOnMap(r)
        },

        showResult: (reportId, id) => {
          const s = get()
          const r = s.reports.find((x) => x.id === reportId)
          if (!r || r.status !== 'done') return
          const again = s.analysis.reportId === reportId && s.analysis.selectedResultId === id
          set({ selectedReportId: r.id, selectedPlot: r.plotId, viewer: null })
          if (s.analysis.reportId !== reportId || s.analysis.stage !== 'results') showReportOnMap(r)
          if (get().analysis.reportId !== reportId) return // busy drawing or generating: leave it
          const hasLayer = !!r.results?.[id]?.layer
          set((s2) => ({ analysis: { ...s2.analysis, selectedResultId: again ? null : id, layerVisible: !again && hasLayer, overview: false } }))
        },

        setViewerMode: (mode) => set((s) => (s.viewer ? { viewer: { ...s.viewer, mode } } : {})),
        closeViewer: () => set({ viewer: null }),

        updateReportEdits: (id, edits) =>
          set((s) => ({ reports: s.reports.map((r) => (r.id === id ? { ...r, edits, editedAt: Date.now() } : r)) })),

        setReportSnapshot: (id, snapshot) => set((s) => ({ reports: s.reports.map((r) => (r.id === id ? { ...r, snapshot } : r)) })),

        deleteReport: (id) =>
          set((s) => {
            const r = s.reports.find((x) => x.id === id)
            if (!r) return {}
            return {
              reports: s.reports.filter((x) => x.id !== id),
              plots: s.plots.map((p) => (p.id === r.plotId ? { ...p, verdict: null } : p)),
              selectedReportId: s.selectedReportId === id ? null : s.selectedReportId,
              viewer: s.viewer?.reportId === id ? null : s.viewer,
            }
          }),

        rerunPlot: (plotId) => {
          const s = get()
          const plot = s.plots.find((p) => p.id === plotId)
          if (!plot || s.analysis.stage === 'generating') return
          const last = s.reports.find((r) => r.plotId === plotId)
          set((s2) => ({
            viewer: null,
            analysis: {
              ...s2.analysis,
              vertices: plot.vertices,
              closed: true,
              plotId,
              selected: last?.queue ?? DEFAULT_SELECTED,
              ...(last?.intent ?? {}),
            },
          }))
          get().generateReport()
        },

        editPlot: (plotId) => {
          const s = get()
          const plot = s.plots.find((p) => p.id === plotId)
          if (!plot || s.analysis.stage === 'generating') return
          const last = s.reports.find((r) => r.plotId === plotId)
          set((s2) => ({
            viewer: null,
            tool: 'draw',
            selectedPlot: plotId,
            analysis: {
              ...s2.analysis,
              stage: 'configure',
              configStep: 'criteria',
              vertices: plot.vertices,
              closed: true,
              plotId,
              reportId: last?.id ?? null,
              selected: last?.queue ?? DEFAULT_SELECTED,
              selectedResultId: null,
              layerVisible: false,
              overview: false,
              ...(last?.intent ?? {}),
            },
          }))
        },

        selectSavedPlot: (id) => {
          const s = get()
          const latest = s.reports.filter((r) => r.plotId === id && r.status === 'done').sort(byNewest)[0]
          set({ selectedPlot: id })
          const busy = s.analysis.stage === 'generating' || s.analysis.stage === 'drawing' || s.analysis.stage === 'configure'
          // Shows the plot's report on the map.
          if (latest && !busy) showReportOnMap(latest)
          get().zoomToPlot(id)
        },

        zoomToPlot: (id) => {
          const p = get().plots.find((x) => x.id === id)
          const poly = p && plotPolygon(p.vertices)
          if (poly) mapHandle.current?.fitBounds(bbox(poly) as [number, number, number, number], { padding: 120, maxZoom: 19, duration: 900 })
        },

        renamePlot: (id, name) => {
          const trimmed = name.trim()
          if (!trimmed) return
          set((s) => ({
            plots: s.plots.map((p) => (p.id === id ? { ...p, name: trimmed } : p)),
            reports: s.reports.map((r) => (r.plotId === id ? { ...r, plotName: trimmed } : r)),
          }))
        },

        deletePlot: (id) =>
          set((s) => {
            const gone = new Set(s.reports.filter((r) => r.plotId === id).map((r) => r.id))
            const onThisPlot = s.analysis.plotId === id
            return {
              plots: s.plots.filter((p) => p.id !== id),
              reports: s.reports.filter((r) => r.plotId !== id),
              selectedReportId: s.selectedReportId && gone.has(s.selectedReportId) ? null : s.selectedReportId,
              viewer: s.viewer && gone.has(s.viewer.reportId) ? null : s.viewer,
              selectedPlot: s.selectedPlot === id ? '' : s.selectedPlot,
              ...(onThisPlot ? { tool: 'select' as ToolId, analysis: { ...freshAnalysis(), starred: s.analysis.starred } } : {}),
            }
          }),

        setTool: (tool) => {
          const a = get().analysis
          if (tool !== 'draw') {
            // Picking another tool dismisses the start card.
            closeStartCard()
            return set({ tool })
          }
          // Draw plot runs the whole analysis flow. A plot that already has a report (its results
          // showing, or nothing open) stays in the list, and Draw plot starts a new one.
          const reported = !!a.plotId && get().plots.some((p) => p.id === a.plotId)
          if (a.stage === 'results' || (a.stage === null && reported)) return get().startDrawing()
          // While drawing, configuring or generating it stays on that step (no restart); ✕ / Escape ends it.
          if (a.stage !== null) return set({ tool })
          // A drawn plot without a report yet: re-open its configure step. Otherwise the start card.
          if (a.closed && a.vertices.length >= 3) return set({ tool, leftOpen: false, analysis: { ...a, stage: 'configure', configStep: 'what' } })
          set({ tool, leftOpen: false, analysis: { ...freshAnalysis(), starred: a.starred, stage: 'start' } })
        },
        setToolMode: (tool, mode) => {
          closeStartCard()
          set((s) => ({ tool, toolModes: { ...s.toolModes, [tool]: mode } }))
        },

        setView: (view) => set({ view }),

        closeComment: () => set({ commentOpen: false }),

        toggleResolved: () =>
          set((s) => ({
            resolved: !s.resolved,
            activity: [
              { id: uid(), dot: '#2E9E5B', subject: ME.name, text: s.resolved ? ' reopened comment #3' : ' resolved comment #3' },
              ...s.activity,
            ],
          })),

        sendMessage: (body, attachment) => {
          const text = body.trim()
          if (!text && !attachment) return
          set((s) => ({
            messages: [...s.messages, { id: uid(), author: ME.name, person: ME.person, meta: 'now', body: text, attachment }],
          }))
        },

        toggleSignOff: (label) =>
          set((s) => {
            const signOffs = s.signOffs.map((o) => (o.label === label ? { ...o, done: !o.done } : o))
            // Withdrawing a sign-off invalidates an earlier decision.
            return { signOffs, decision: signOffs.every((o) => o.done) ? s.decision : null }
          }),

        decide: (d) => {
          if (!get().signOffs.every((o) => o.done)) return
          set((s) => ({
            decision: d,
            activity: [
              { id: uid(), dot: d === 'go' ? '#2E9E5B' : '#D64545', subject: ME.name, text: d === 'go' ? ' decided Go' : ' decided No-go' },
              ...s.activity,
            ],
          }))
        },

        // Moves the camera once, right here; nothing re-centres the map afterwards.
        goToPlace: (place) => {
          flyToPlace(place)
          set((s) => {
            const recentSearches = [place, ...s.recentSearches.filter((p) => p.key !== place.key)].slice(0, MAX_RECENTS)
            saveRecents(recentSearches)
            return {
              searchResult: { name: place.title, lng: place.lng, lat: place.lat },
              coverage: isInCatalonia(place.lng, place.lat) ? 'full' : 'none',
              recentSearches,
              searchSources: s.searchSources.includes(place.source) ? s.searchSources : [...s.searchSources, place.source],
            }
          })
        },

        setSearchOpen: (searchOpen) => set({ searchOpen }),

        setMapCenter: (mapCenter) => set({ mapCenter }),
        setMapZoom: (mapZoom) => set({ mapZoom }),

        /* ---------- Analysis flow ---------- */

        closeStart: () => set((s) => ({ tool: 'select', analysis: { ...s.analysis, stage: null } })),

        startDrawing: () =>
          set((s) =>
            s.analysis.stage === 'drawing'
              ? { tool: 'draw', searchResult: null }
              : { tool: 'draw', leftOpen: false, searchResult: null, analysis: { ...freshAnalysis(), starred: s.analysis.starred, stage: 'drawing' } },
          ),

        addVertex: (p) =>
          set((s) => (s.analysis.closed ? {} : { analysis: { ...s.analysis, vertices: [...s.analysis.vertices, p] } })),

        // Backspace: removes the last corner and re-opens a closed ring.
        undoVertex: () =>
          set((s) => ({
            analysis: s.analysis.closed
              ? { ...s.analysis, closed: false }
              : { ...s.analysis, vertices: s.analysis.vertices.slice(0, -1) },
          })),

        closePlot: () => set((s) => (s.analysis.vertices.length >= 3 ? { analysis: { ...s.analysis, closed: true } } : {})),

        finishPlot: () =>
          set((s) =>
            s.analysis.vertices.length >= 3
              ? { tool: 'draw', analysis: { ...s.analysis, closed: true, stage: 'configure', configStep: 'what' } }
              : {},
          ),

        setConfigStep: (configStep) => set((s) => ({ analysis: { ...s.analysis, configStep } })),

        toggleCharacteristic: (id) =>
          set((s) => {
            const sel = s.analysis.selected
            return { analysis: { ...s.analysis, selected: sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id] } }
          }),

        resetCharacteristics: () =>
          set((s) => ({ analysis: { ...s.analysis, selected: [], intent: null, floors: null, footprint: null, criteria: emptyCriteria() } })),
        setCharacteristics: (ids) => set((s) => ({ analysis: { ...s.analysis, selected: [...ids] } })),

        setIntent: (intent) => set((s) => ({ analysis: { ...s.analysis, intent } })),
        setFloors: (floors) => set((s) => ({ analysis: { ...s.analysis, floors } })),
        setFootprint: (footprint) => set((s) => ({ analysis: { ...s.analysis, footprint } })),

        setThreshold: (key, value) =>
          set((s) => {
            const thresholds = { ...s.analysis.criteria.thresholds }
            if (value === null) delete thresholds[key]
            else thresholds[key] = value
            return { analysis: { ...s.analysis, criteria: { ...s.analysis.criteria, thresholds } } }
          }),
        setDealbreakers: (dealbreakers) =>
          set((s) => ({ analysis: { ...s.analysis, criteria: { ...s.analysis.criteria, dealbreakers: dealbreakers && [...dealbreakers] } } })),
        resetCriteria: () => set((s) => ({ analysis: { ...s.analysis, criteria: emptyCriteria() } })),

        // Opens the left column; the plot's report row shows "Generating…". One report per plot:
        // the existing one is replaced when the new run finishes (and kept if it is cancelled).
        generateReport: () => {
          const s0 = get()
          const saved0 = s0.analysis.plotId ? s0.plots.find((p) => p.id === s0.analysis.plotId) : undefined
          const previous = saved0 ? s0.reports.find((r) => r.plotId === saved0.id && r.status === 'done') : undefined
          if (saved0 && previous && !window.confirm(`Replace the existing report for ${saved0.name}?`)) return
          set((s) => {
            const a = s.analysis
            const queue = ANALYSIS_ORDER.filter((id) => a.selected.includes(id))
            if (!queue.length || a.vertices.length < 3) return {}
            const saved = a.plotId ? s.plots.find((p) => p.id === a.plotId) : undefined
            const plotId = saved?.id ?? newId()
            const location = s.searchResult?.name ?? s.projects[s.activeTabId]?.location ?? null
            const report: Report = {
              id: newId(),
              plotId,
              plotName: saved?.name ?? nextPlotName(s.plots, location),
              vertices: a.vertices,
              queue,
              startedAt: Date.now(),
              status: 'generating',
              intent: { intent: a.intent, floors: a.floors, footprint: a.footprint, criteria: a.criteria },
              // The team's notes, choices and answers carry over to the new run.
              edits: previous?.edits,
              teamValues: previous?.teamValues,
              editedAt: previous?.editedAt ?? null,
            }
            return {
              leftOpen: true,
              viewer: null,
              selectedReportId: report.id,
              selectedPlot: plotId,
              reports: [...s.reports.filter((r) => r.status === 'done'), report],
              analysis: {
                ...a,
                stage: 'generating',
                queue,
                resolved: 0,
                startedAt: report.startedAt,
                selectedResultId: null,
                layerVisible: false,
                overview: false,
                plotId,
                reportId: report.id,
              },
            }
          })
          // Real data: the generating animation waits for this answer (AnalysisFlow).
          const id = get().analysis.reportId
          if (id) get().runReport(id)
        },

        runReport: (reportId) => {
          if (inFlight.has(reportId)) return
          const report = get().reports.find((r) => r.id === reportId && r.status === 'generating')
          if (!report || report.results !== undefined || report.error) return
          inFlight.add(reportId)
          // Only the overrides for the characteristics in this run are sent.
          const criteria = report.intent?.criteria ? criteriaFor(report.intent.criteria, null, report.queue) : null
          analysePlot(report.plotName, report.vertices, report.queue, report.intent?.intent ?? null, criteria, report.teamValues ?? null)
            .then((out) => get().receiveResults(reportId, out))
            .catch((e: unknown) => {
              if (leaving) return // cancelled by a reload, not failed: asked again on the next load
              get().receiveResults(reportId, null, e instanceof Error ? e.message : 'The analysis failed')
            })
            .finally(() => inFlight.delete(reportId))
        },

        // Fills the report wherever it lives: the user may have switched tabs while it ran.
        receiveResults: (reportId, out, error) =>
          set((s) => {
            const fill = (r: Report): Report =>
              r.id !== reportId
                ? r
                : out
                  ? {
                      ...r,
                      backendId: out.projectId,
                      results: out.results,
                      verdict: out.verdict,
                      dealbreakers: out.dealbreakers,
                      area: out.area,
                      charts: out.charts,
                      error: out.error,
                    }
                  : { ...r, results: {}, error: error ?? 'The analysis failed' }
            const projects = Object.fromEntries(
              Object.entries(s.projects).map(([id, p]) => [id, p.reports?.some((r) => r.id === reportId) ? { ...p, reports: p.reports.map(fill) } : p]),
            )
            return { reports: s.reports.map(fill), projects }
          }),

        setTeamValue: async (reportId, key, value, author, note) => {
          const r = get().reports.find((x) => x.id === reportId)
          if (!r?.backendId) throw new Error('Re-run the analysis on the plot to add the team’s answers.')
          applyTeamUpdate(reportId, await saveTeamValue(r.backendId, key, value, author, note))
        },

        removeTeamValue: async (reportId, key) => {
          const r = get().reports.find((x) => x.id === reportId)
          if (!r?.backendId) return
          applyTeamUpdate(reportId, await deleteTeamValue(r.backendId, key))
        },

        resolveNext: () =>
          set((s) => ({ analysis: { ...s.analysis, resolved: Math.min(s.analysis.queue.length, s.analysis.resolved + 1) } })),

        finishReport: () =>
          set((s) => {
            const a = s.analysis
            const r = s.reports.find((x) => x.id === a.reportId)
            if (!r) return { analysis: { ...a, stage: 'results' } }
            // A re-run that failed outright (no results) never replaces a good report: keep the
            // earlier one, drop the failed one, and say on the kept report that the re-run failed.
            const previous = s.reports.find((x) => x.plotId === r.plotId && x.id !== r.id && x.status === 'done')
            if (previous && r.error && Object.keys(r.results ?? {}).length === 0) {
              return {
                analysis: {
                  ...a,
                  stage: 'results',
                  vertices: previous.vertices,
                  closed: true,
                  queue: previous.queue,
                  selected: previous.queue,
                  resolved: previous.queue.length,
                  startedAt: previous.startedAt,
                  reportId: previous.id,
                  selectedResultId: null,
                  layerVisible: false,
                  overview: true,
                },
                reports: s.reports.filter((x) => x.id !== r.id).map((x) => (x.id === previous.id ? { ...x, rerunError: r.error } : x)),
                selectedReportId: previous.id,
              }
            }
            const verdict = reportLevel(r)
            const poly = plotPolygon(r.vertices)
            const m2 = poly ? turfArea(poly) : 0
            const existing = s.plots.find((p) => p.id === r.plotId)
            const plot: SavedPlot = existing
              ? { ...existing, vertices: r.vertices, area: m2, verdict }
              : { id: r.plotId, name: r.plotName, vertices: r.vertices, area: m2, verdict, createdAt: Date.now() }
            return {
              // The finished run opens with every result on the map (the plot is not a bare outline).
              analysis: { ...a, stage: 'results', overview: true, selectedResultId: null, layerVisible: false },
              // Replaces the plot's previous report.
              reports: s.reports
                .filter((x) => x.plotId !== r.plotId || x.id === r.id)
                .map((x) => (x.id === r.id ? { ...x, status: 'done' as const } : x)),
              selectedReportId: r.id,
              plots: existing ? s.plots.map((p) => (p.id === plot.id ? plot : p)) : [...s.plots, plot],
            }
          }),

        backToConfigure: () =>
          set((s) => ({ analysis: { ...s.analysis, stage: 'configure', configStep: 'what', selectedResultId: null, layerVisible: false, overview: false } })),

        // Selecting a result shows its map layer and opens the detail panel.
        selectResult: (id) => set((s) => ({ analysis: { ...s.analysis, selectedResultId: id, layerVisible: id !== null, overview: false } })),

        // Clicking the plot: every result at once. Again (with nothing selected) goes back to the outline.
        toggleOverview: () =>
          set((s) => {
            const a = s.analysis
            if (a.stage !== 'results') return {}
            return { analysis: { ...a, overview: a.selectedResultId ? true : !a.overview, selectedResultId: null, layerVisible: false } }
          }),

        toggleResultLayer: () => set((s) => ({ analysis: { ...s.analysis, layerVisible: !s.analysis.layerVisible } })),

        toggleStar: (id) =>
          set((s) => {
            const st = s.analysis.starred
            return { analysis: { ...s.analysis, starred: st.includes(id) ? st.filter((x) => x !== id) : [...st, id] } }
          }),

        // Keeps the plot, so Draw plot re-opens the configure step. Leaving mid-generation
        // cancels that report.
        exitAnalysis: () =>
          set((s) => {
            const cancelled = s.analysis.stage === 'generating' ? s.analysis.reportId : null
            return {
              tool: 'select',
              analysis: {
                ...s.analysis,
                stage: null,
                selectedResultId: null,
                layerVisible: false,
                overview: false,
                closed: s.analysis.vertices.length >= 3,
                reportId: cancelled ? null : s.analysis.reportId,
              },
              ...(cancelled
                ? {
                    reports: s.reports.filter((r) => r.id !== cancelled),
                    selectedReportId: s.selectedReportId === cancelled ? null : s.selectedReportId,
                  }
                : {}),
            }
          }),

        clearRecentSearches: () => {
          saveRecents([])
          set({ recentSearches: [] })
        },
      }
    },
    {
      name: 'smart-valley.projects',
      version: 1,
      partialize: (s): Persisted => ({ projects: s.projects, openTabIds: s.openTabIds, activeTabId: s.activeTabId }),
      // Restores the tabs and loads the active project's map state into the live fields.
      merge: (persisted, current) => {
        const p = persisted as Partial<Persisted> | undefined
        const raw = p?.projects
        if (!raw || !Object.keys(raw).length) return current
        const projects = Object.fromEntries(Object.entries(raw).map(([id, pr]) => [id, normalize(pr)]))
        const active = p.activeTabId && projects[p.activeTabId] ? p.activeTabId : DASHBOARD
        const openTabIds = (p.openTabIds ?? []).filter((id) => projects[id])
        if (active !== DASHBOARD && !openTabIds.includes(active)) openTabIds.push(active)
        return { ...current, projects, openTabIds, activeTabId: active, ...(active !== DASHBOARD ? workspaceOf(projects[active]) : {}) }
      },
    },
  ),
)

/** Keeps the active project in sync with the live map state (and so with localStorage). */
useApp.subscribe((s, prev) => {
  if (s.activeTabId !== prev.activeTabId || !s.projects[s.activeTabId]) return
  if (
    s.analysis !== prev.analysis ||
    s.searchResult !== prev.searchResult ||
    s.messages !== prev.messages ||
    s.commentOpen !== prev.commentOpen ||
    s.resolved !== prev.resolved ||
    s.coverage !== prev.coverage ||
    s.tool !== prev.tool ||
    s.mapCenter !== prev.mapCenter ||
    s.plots !== prev.plots ||
    s.reports !== prev.reports ||
    s.leftOpen !== prev.leftOpen ||
    s.selectedReportId !== prev.selectedReportId
  ) {
    useApp.setState(saveActive(s))
  }
})

/* ---------- Helpers ---------- */

/** True while focus is in a text field, so single-key shortcuts don't fire. */
export const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))

/** Keyboard activation (Enter / Space) for non-button elements given role="button" | "switch". */
export const onActivate = (fn: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    fn()
  }
}
