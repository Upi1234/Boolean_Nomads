import { create } from 'zustand'
import type { KeyboardEvent } from 'react'
import type { Place, SearchSource } from './lib/geocode'
import { isInCatalonia } from './lib/regions'
import { START_CENTER } from './data/plot'
import { START_ZOOM } from './lib/mapHandle'
import { ANALYSIS_ORDER, DEFAULT_SELECTED, type CharacteristicId, type IntentId, type LngLat } from './data/analysis'

/* ---------- Types ---------- */

export type LayerId = 'satellite' | 'labels' | 'terrain' | 'plot' | 'slope' | 'flood' | 'constraints' | 'comments'
export type Basemap = 'satellite' | 'map'
/** Map view switch: street basemap, imagery, or imagery + terrain at pitch 60. */
export type View = 'map' | 'satellite' | '3d'
export type ToolId = 'select' | 'draw' | 'measure' | 'comment' | 'note' | 'attach' | 'analyse'
export type RailId = 'plots' | 'report' | 'layers' | 'comments'
/** Sub-modes picked from the toolbar's chevron menus. */
export interface ToolModes {
  select: 'select' | 'hand'
  draw: 'polygon' | 'parcel'
  measure: 'distance' | 'area' | 'elevation'
  attach: 'photo' | 'document'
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
export type ConfigStep = 'plot' | 'what' | 'intent' | 'review'
export const CONFIG_STEPS: { id: ConfigStep; label: string }[] = [
  { id: 'plot', label: 'Plot' },
  { id: 'what', label: 'What to analyse' },
  { id: 'intent', label: 'Building intent' },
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
  intent: IntentId
  /** Generation progress: how many of `queue` have resolved. */
  queue: CharacteristicId[]
  resolved: number
  /** When the report was started (shown as HH:MM). */
  startedAt: number | null
  selectedResultId: CharacteristicId | null
  /** The selected result's map layer is shown ("Show layer" toggles it). */
  layerVisible: boolean
  starred: CharacteristicId[]
}

const freshAnalysis = (): Analysis => ({
  stage: null,
  vertices: [],
  closed: false,
  configStep: 'what',
  selected: [...DEFAULT_SELECTED],
  intent: 'house',
  queue: [],
  resolved: 0,
  startedAt: null,
  selectedResultId: null,
  layerVisible: false,
  starred: [],
})

/** The signed-in user (rendered with the "A" avatar). */
export const ME = { name: 'You', person: 'a' as PersonId }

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
  /** Left rail + panel docked open. */
  leftOpen: boolean
  activeRail: RailId
  tool: ToolId
  toolModes: ToolModes
  view: View
  /** Selected plot row in the left panel. */
  selectedPlot: string
  /** Bumped on every plot click, so MapView re-flies even to the same plot. */
  plotFlyTick: number
  selectedCheck: string
  layers: Record<LayerId, boolean>
  slopeOpacity: number
  commentOpen: boolean
  resolved: boolean
  messages: ThreadMessage[]
  activity: Activity[]
  signOffs: SignOff[]
  decision: Decision
  coverage: Coverage
  /** Last place picked in search; MapView flies to it whenever it changes. */
  searchPlace: Place | null
  recentSearches: Place[]
  /** Geocoders whose results have been used, for map attribution. */
  searchSources: SearchSource[]
  /** Updated when the map stops moving; biases search towards what's on screen. */
  mapCenter: [number, number]
  /** Live map zoom, for the zoom readout. */
  mapZoom: number
  analysis: Analysis

  setLeftOpen: (open: boolean) => void
  toggleLeft: () => void
  /** Switches rail section; clicking the active one again closes the panel. */
  pickRail: (id: RailId) => void
  setTool: (id: ToolId) => void
  setToolMode: <K extends keyof ToolModes>(tool: K, mode: ToolModes[K]) => void
  setView: (v: View) => void
  selectPlot: (id: string) => void
  selectCheck: (id: string) => void
  toggleLayer: (id: LayerId) => void
  setSlopeOpacity: (v: number) => void
  closeComment: () => void
  toggleResolved: () => void
  sendMessage: (body: string, attachment?: ThreadMessage['attachment']) => void
  toggleSignOff: (label: string) => void
  decide: (d: Exclude<Decision, null>) => void
  goToPlace: (place: Place) => void
  clearRecentSearches: () => void
  setMapCenter: (c: [number, number]) => void
  setMapZoom: (z: number) => void

  /* Analysis flow */
  /** Start card ✕ / Escape: back to idle with the Select tool. */
  closeStart: () => void
  /** Start card buttons: draw a polygon, or pick a cadastral parcel (coming soon). */
  chooseStart: (mode: 'draw' | 'parcel') => void
  startDrawing: () => void
  addVertex: (p: LngLat) => void
  undoVertex: () => void
  closePlot: () => void
  finishPlot: () => void
  setConfigStep: (step: ConfigStep) => void
  toggleCharacteristic: (id: CharacteristicId) => void
  resetCharacteristics: () => void
  setIntent: (id: IntentId) => void
  generateReport: () => void
  resolveNext: () => void
  showResults: () => void
  backToConfigure: () => void
  selectResult: (id: CharacteristicId | null) => void
  toggleResultLayer: () => void
  toggleStar: (id: CharacteristicId) => void
  exitAnalysis: () => void
}

let nextId = 100
const uid = () => String(nextId++)

export const useApp = create<AppState>()((set, get) => {
  const closeStartCard = () => set((s) => (s.analysis.stage === 'start' ? { analysis: { ...s.analysis, stage: null } } : {}))

  return {
    leftOpen: false,
    activeRail: 'plots',
    tool: 'select',
    toolModes: { select: 'select', draw: 'polygon', measure: 'distance', attach: 'photo' },
    view: 'satellite',
    selectedPlot: 'plot-08',
    plotFlyTick: 0,
    selectedCheck: 'slope',
    layers: {
      satellite: true,
      labels: true,
      terrain: true,
      plot: true,
      slope: true,
      flood: false,
      constraints: false,
      comments: true,
    },
    slopeOpacity: 70,
    commentOpen: true,
    resolved: false,
    messages: [
      {
        id: '1',
        author: 'Jordi',
        person: 'jordi',
        meta: 'Technical · 2h',
        body: 'Retaining wall needed here, ~25 m long. @Pere can you price it?',
      },
      {
        id: '2',
        author: 'Pere',
        person: 'pere',
        meta: 'Cost · 1h',
        body: 'Approx. €18,000. Added to option B.',
        attachment: { name: 'quote.pdf', size: '84 KB' },
      },
    ],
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
    coverage: isInCatalonia(...START_CENTER) ? 'full' : 'none',
    searchPlace: null,
    recentSearches: loadRecents(),
    searchSources: ['cartociudad'],
    mapCenter: START_CENTER,
    mapZoom: START_ZOOM,
    analysis: freshAnalysis(),

    setLeftOpen: (leftOpen) => set({ leftOpen }),
    toggleLeft: () => set((s) => ({ leftOpen: !s.leftOpen })),
    pickRail: (id) => set((s) => (s.leftOpen && s.activeRail === id ? { leftOpen: false } : { activeRail: id, leftOpen: true })),

    setTool: (tool) => {
      // Picking a tool other than Draw plot / Analyse dismisses the start card.
      if (tool !== 'analyse' && tool !== 'draw') closeStartCard()
      set({ tool })
      if (tool === 'draw') {
        // The Draw plot button opens the start card (keeps an in-progress drawing).
        const a = get().analysis
        if (a.stage !== 'drawing' && a.stage !== 'start') set({ leftOpen: false, analysis: { ...freshAnalysis(), starred: a.starred, stage: 'start' } })
      }
      if (tool === 'analyse') {
        // Re-open the flow on the existing plot, or start by drawing one.
        const a = get().analysis
        if (a.stage === null) {
          if (a.closed && a.vertices.length >= 3) set({ leftOpen: false, analysis: { ...a, stage: 'configure', configStep: 'what' } })
          else set({ analysis: { ...freshAnalysis(), starred: a.starred, stage: 'start' } })
        }
      }
    },
    setToolMode: (tool, mode) => {
      closeStartCard()
      set((s) => ({ tool, toolModes: { ...s.toolModes, [tool]: mode } }))
      if (tool === 'draw' && mode === 'polygon') get().startDrawing()
    },

    setView: (view) => set({ view }),

    selectPlot: (id) => set((s) => ({ selectedPlot: id, plotFlyTick: s.plotFlyTick + 1 })),

    selectCheck: (id) => set({ selectedCheck: id }),

    toggleLayer: (id) => set((s) => ({ layers: { ...s.layers, [id]: !s.layers[id] } })),

    setSlopeOpacity: (v) => set({ slopeOpacity: Math.round(Math.min(100, Math.max(0, v))) }),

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

    goToPlace: (place) =>
      set((s) => {
        // A fresh object each time, so picking the same place again still re-flies.
        const recentSearches = [place, ...s.recentSearches.filter((p) => p.key !== place.key)].slice(0, MAX_RECENTS)
        saveRecents(recentSearches)
        return {
          searchPlace: { ...place },
          coverage: isInCatalonia(place.lng, place.lat) ? 'full' : 'none',
          recentSearches,
          searchSources: s.searchSources.includes(place.source) ? s.searchSources : [...s.searchSources, place.source],
        }
      }),

    setMapCenter: (mapCenter) => set({ mapCenter }),
    setMapZoom: (mapZoom) => set({ mapZoom }),

    /* ---------- Analysis flow ---------- */

    closeStart: () => set((s) => ({ tool: 'select', analysis: { ...s.analysis, stage: null } })),

    chooseStart: (mode) => {
      set((s) => ({ toolModes: { ...s.toolModes, draw: mode === 'draw' ? 'polygon' : 'parcel' } }))
      get().startDrawing()
    },

    startDrawing: () =>
      set((s) =>
        s.analysis.stage === 'drawing'
          ? { tool: 'draw' }
          : { tool: 'draw', leftOpen: false, analysis: { ...freshAnalysis(), starred: s.analysis.starred, stage: 'drawing' } },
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
          ? { tool: 'analyse', analysis: { ...s.analysis, closed: true, stage: 'configure', configStep: 'what' } }
          : {},
      ),

    setConfigStep: (configStep) => set((s) => ({ analysis: { ...s.analysis, configStep } })),

    toggleCharacteristic: (id) =>
      set((s) => {
        const sel = s.analysis.selected
        return { analysis: { ...s.analysis, selected: sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id] } }
      }),

    resetCharacteristics: () => set((s) => ({ analysis: { ...s.analysis, selected: [...DEFAULT_SELECTED], intent: 'house' } })),

    setIntent: (intent) => set((s) => ({ analysis: { ...s.analysis, intent } })),

    generateReport: () =>
      set((s) => {
        const queue = ANALYSIS_ORDER.filter((id) => s.analysis.selected.includes(id))
        if (!queue.length) return {}
        return {
          leftOpen: false,
          analysis: { ...s.analysis, stage: 'generating', queue, resolved: 0, startedAt: Date.now(), selectedResultId: null, layerVisible: false },
        }
      }),

    resolveNext: () =>
      set((s) => ({ analysis: { ...s.analysis, resolved: Math.min(s.analysis.queue.length, s.analysis.resolved + 1) } })),

    showResults: () => set((s) => ({ analysis: { ...s.analysis, stage: 'results' } })),

    backToConfigure: () =>
      set((s) => ({ analysis: { ...s.analysis, stage: 'configure', configStep: 'what', selectedResultId: null, layerVisible: false } })),

    // Selecting a result shows its map layer and opens the detail panel.
    selectResult: (id) => set((s) => ({ analysis: { ...s.analysis, selectedResultId: id, layerVisible: id !== null } })),

    toggleResultLayer: () => set((s) => ({ analysis: { ...s.analysis, layerVisible: !s.analysis.layerVisible } })),

    toggleStar: (id) =>
      set((s) => {
        const st = s.analysis.starred
        return { analysis: { ...s.analysis, starred: st.includes(id) ? st.filter((x) => x !== id) : [...st, id] } }
      }),

    // Keeps the plot, so the Analyse tool re-opens the configure step.
    exitAnalysis: () =>
      set((s) => ({
        tool: 'select',
        analysis: { ...s.analysis, stage: null, selectedResultId: null, layerVisible: false, closed: s.analysis.vertices.length >= 3 },
      })),

    clearRecentSearches: () => {
      saveRecents([])
      set({ recentSearches: [] })
    },
  }
})

/* ---------- Helpers ---------- */

/** Basemap and 2D/3D implied by the view switch. */
export const basemapOf = (v: View): Basemap => (v === 'map' ? 'map' : 'satellite')
export const is3d = (v: View) => v === '3d'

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
