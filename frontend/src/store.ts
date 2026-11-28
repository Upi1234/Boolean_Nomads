import { create } from 'zustand'
import type { KeyboardEvent } from 'react'
import type { Place, SearchSource } from './lib/geocode'
import { isInCatalonia } from './lib/regions'
import { START_CENTER } from './data/plot'

/* ---------- Types ---------- */

export type LayerId = 'satellite' | 'labels' | 'terrain' | 'slope' | 'flood' | 'constraints'
export type ViewMode = '2d' | '3d'
export type Basemap = 'satellite' | 'map'
export type ToolId = 'select' | 'comment' | 'note' | 'photo' | 'doc' | 'measure' | 'house' | 'actions'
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
  selectedCheck: string
  layers: Record<LayerId, boolean>
  viewMode: ViewMode
  basemap: Basemap
  slopeOpacity: number
  activeTool: ToolId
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

  selectCheck: (id: string) => void
  toggleLayer: (id: LayerId) => void
  toggleViewMode: () => void
  setBasemap: (b: Basemap) => void
  setSlopeOpacity: (v: number) => void
  setTool: (id: ToolId) => void
  closeComment: () => void
  toggleResolved: () => void
  sendMessage: (body: string, attachment?: ThreadMessage['attachment']) => void
  toggleSignOff: (label: string) => void
  decide: (d: Exclude<Decision, null>) => void
  goToPlace: (place: Place) => void
  clearRecentSearches: () => void
  setMapCenter: (c: [number, number]) => void
}

let nextId = 100
const uid = () => String(nextId++)

export const useApp = create<AppState>()((set, get) => ({
  selectedCheck: 'slope',
  layers: { satellite: true, labels: true, terrain: true, slope: true, flood: false, constraints: false },
  viewMode: '2d',
  basemap: 'satellite',
  slopeOpacity: 70,
  activeTool: 'comment',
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

  selectCheck: (id) => set({ selectedCheck: id }),

  toggleLayer: (id) => set((s) => ({ layers: { ...s.layers, [id]: !s.layers[id] } })),

  toggleViewMode: () => set((s) => ({ viewMode: s.viewMode === '2d' ? '3d' : '2d' })),

  setBasemap: (basemap) => set({ basemap }),

  setSlopeOpacity: (v) => set({ slopeOpacity: Math.round(Math.min(100, Math.max(0, v))) }),

  setTool: (id) => set(id === 'comment' ? { activeTool: id, commentOpen: true } : { activeTool: id }),

  closeComment: () =>
    set((s) => ({ commentOpen: false, activeTool: s.activeTool === 'comment' ? 'select' : s.activeTool })),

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

  clearRecentSearches: () => {
    saveRecents([])
    set({ recentSearches: [] })
  },
}))

/* ---------- Helpers ---------- */

/** Keyboard activation (Enter / Space) for non-button elements given role="button" | "switch". */
export const onActivate = (fn: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    fn()
  }
}
