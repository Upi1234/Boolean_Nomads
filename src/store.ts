import { create } from 'zustand'
import type { KeyboardEvent } from 'react'

/* ---------- Types ---------- */

export type LayerId = 'satellite' | 'labels' | 'terrain' | 'slope' | 'flood' | 'constraints'
export type ViewMode = '2d' | '3d'
export type Basemap = 'satellite' | 'map'
export type ToolId = 'select' | 'comment' | 'note' | 'photo' | 'doc' | 'measure' | 'house' | 'actions'
export type PersonId = 'jordi' | 'marta' | 'pere' | 'a'
export type Decision = 'go' | 'no-go' | null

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
}))

/* ---------- Helpers ---------- */

/** Keyboard activation (Enter / Space) for non-button elements given role="button" | "switch". */
export const onActivate = (fn: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    fn()
  }
}
