import { useCallback, useRef, useState } from 'react'
import { onActivate, useApp, type Project } from '../store'
import { VERDICT_CHIP } from '../data/analysis'
import { projectLocation } from '../lib/project'
import { MoreIcon, PlusIcon, SearchIcon } from './icons'
import { InlineName } from './InlineName'
import { Menu, useDismiss } from './ui'

/* ---------- Helpers ---------- */

function timeAgo(t: number) {
  const min = Math.floor((Date.now() - t) / 60000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min ago`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.floor(h / 24)
  if (d < 30) return `${d} d ago`
  return new Date(t).toLocaleDateString()
}

const locationOf = projectLocation

/* ---------- Thumbnail ---------- */

const THUMB_W = 240
const THUMB_H = 120
const THUMB_PAD = 22

/** Map placeholder with the plot outline, fitted into the card (equirectangular, scaled by cos(lat)). */
function PlotThumb({ project }: { project: Project }) {
  const ring = project.plot?.geometry.coordinates[0]
  let points = ''
  if (ring) {
    const k = Math.cos((ring[0][1] * Math.PI) / 180)
    const xs = ring.map((c) => c[0] * k)
    const ys = ring.map((c) => -c[1])
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const scale = Math.min((THUMB_W - 2 * THUMB_PAD) / (x1 - x0 || 1e-9), (THUMB_H - 2 * THUMB_PAD) / (y1 - y0 || 1e-9))
    const ox = (THUMB_W - (x1 - x0) * scale) / 2
    const oy = (THUMB_H - (y1 - y0) * scale) / 2
    points = xs.map((x, i) => `${(ox + (x - x0) * scale).toFixed(1)},${(oy + (ys[i] - y0) * scale).toFixed(1)}`).join(' ')
  }
  return (
    <svg viewBox={`0 0 ${THUMB_W} ${THUMB_H}`} className="block w-full h-30 rounded-t-[12px] bg-ui-track" aria-hidden>
      <defs>
        <pattern id="sv-thumb-grid" width="16" height="16" patternUnits="userSpaceOnUse">
          <path d="M16 0H0V16" fill="none" stroke="#DADADA" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width={THUMB_W} height={THUMB_H} fill="url(#sv-thumb-grid)" />
      {ring ? (
        <polygon points={points} fill="#1A1A1A0F" stroke="#1A1A1A" strokeWidth="1.5" strokeLinejoin="round" />
      ) : (
        <g transform={`translate(${THUMB_W / 2 - 12} ${THUMB_H / 2 - 12})`}>
          <path d="M5 7l9-3 6 8-5 8-10-3z" fill="none" stroke="#B5B5B5" strokeWidth="1.5" strokeLinejoin="round" strokeDasharray="3 2" />
        </g>
      )}
    </svg>
  )
}

/* ---------- Cards ---------- */

const CARD = 'w-60 rounded-[13px] text-left cursor-pointer'

function NewCard() {
  const newAnalysis = useApp((s) => s.newAnalysis)
  return (
    <button
      type="button"
      onClick={newAnalysis}
      className={`${CARD} min-h-[202px] flex flex-col items-center justify-center gap-2 border border-dashed border-[#C9C9C9] text-ui-fg-muted hover:bg-ui-track hover:text-ui-fg`}
    >
      <span className="flex items-center justify-center size-9 rounded-full bg-ui-surface-raised shadow-ui-active">
        <PlusIcon size={18} />
      </span>
      <span className="font-medium text-[13px]/4">New analysis</span>
    </button>
  )
}

function ProjectCard({ project }: { project: Project }) {
  const { activate, renameProject, duplicateProject, deleteProject } = useApp.getState()
  const [menuOpen, setMenuOpen] = useState(false)
  const [renameTick, setRenameTick] = useState(0)
  const menuRef = useRef<HTMLDivElement>(null)
  const closeMenu = useCallback(() => setMenuOpen(false), [])
  useDismiss(menuRef, menuOpen, closeMenu)
  const chip = VERDICT_CHIP[project.verdict ?? 'none']
  const open = () => activate(project.id)
  const run = (fn: () => void) => () => {
    fn()
    closeMenu()
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Open ${project.name}`}
      onClick={open}
      onKeyDown={onActivate(open)}
      className={`${CARD} relative flex flex-col bg-ui-surface-raised border border-ui-border hover:[box-shadow:#0000001A_0px_3px_8px,#0000000F_0px_1px_3px]`}
    >
      <PlotThumb project={project} />
      <div className="flex flex-col gap-1.5 p-3 border-t border-t-ui-border">
        <div className="flex items-center gap-1 min-w-0">
          <InlineName
            value={project.name}
            onRename={(name) => renameProject(project.id, name)}
            editOnDoubleClick={false}
            editTick={renameTick}
            className="min-w-0 grow font-[550] text-ui-fg text-[13px]/4"
          />
          <div ref={menuRef} className="relative shrink-0" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            <button
              type="button"
              aria-label={`${project.name} options`}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
              className="flex items-center justify-center size-6 -my-1 rounded-[5px] cursor-pointer hover:bg-ui-track"
            >
              <MoreIcon />
            </button>
            {menuOpen && (
              <Menu
                label={`${project.name} options`}
                className="top-full right-0 mt-1"
                items={[
                  { label: 'Rename', onSelect: run(() => setRenameTick((t) => t + 1)) },
                  { label: 'Duplicate', onSelect: run(() => duplicateProject(project.id)) },
                  {
                    label: 'Delete',
                    onSelect: run(() => {
                      if (window.confirm(`Delete "${project.name}"? This can't be undone.`)) deleteProject(project.id)
                    }),
                  },
                ]}
              />
            )}
          </div>
        </div>
        <div className="truncate text-ui-fg-muted text-[11px]/3.5">{locationOf(project)}</div>
        {/* The chip gets the full width, so the verdict is never cut ("Deal-breake…"). */}
        <div className="flex flex-col items-start gap-1 pt-0.5">
          <span
            className="flex items-center gap-1.5 py-0.5 px-1.5 rounded-[5px] max-w-full font-medium text-ui-fg text-[11px]/4"
            style={{ backgroundColor: chip.tint }}
          >
            <span className="rounded-full shrink-0 size-1.5" style={{ backgroundColor: chip.dot }} />
            <span className="truncate">{chip.label}</span>
          </span>
          <span className="text-ui-fg-muted text-[11px]/3.5">Updated {timeAgo(project.updatedAt)}</span>
        </div>
      </div>
    </div>
  )
}

/* ---------- Dashboard ---------- */

/** Replaces the map area while the Dashboard tab is active. */
export function Dashboard() {
  const projects = useApp((s) => s.projects)
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const list = Object.values(projects)
    .filter((p) => !q || p.name.toLowerCase().includes(q) || locationOf(p).toLowerCase().includes(q))
    .sort((a, b) => b.updatedAt - a.updatedAt)

  return (
    <div className="[font-synthesis:none] absolute inset-0 overflow-y-auto bg-ui-surface antialiased text-xs/4">
      <div className="flex flex-col gap-6 max-w-[1040px] mx-auto px-8 pt-8 pb-16">
        <div className="flex items-center justify-between gap-4">
          <h1 className="font-semibold text-ui-fg text-xl/7 tracking-[-0.01em]">Analyses</h1>
          <label className="flex items-center gap-2 w-64 h-8 px-2.5 rounded-lg bg-ui-surface-raised border border-ui-border focus-within:border-ui-fg-muted">
            <SearchIcon size={14} color="var(--ui-fg-muted)" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search analyses"
              aria-label="Search analyses"
              className="grow min-w-0 bg-transparent outline-none text-ui-fg text-[13px]/4 placeholder:text-ui-fg-muted"
            />
          </label>
        </div>

        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,240px)]">
          <NewCard />
          {list.map((p) => (
            <ProjectCard key={p.id} project={p} />
          ))}
        </div>

        {q && !list.length && <p className="text-ui-fg-muted text-[13px]/4">No analyses match “{query.trim()}”.</p>}
      </div>
    </div>
  )
}
