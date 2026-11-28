import { useCallback, useEffect, useRef, useState } from 'react'
import { DASHBOARD, useApp, type Project } from '../store'
import { VERDICT_CHIP } from '../data/analysis'
import { CloseIcon, GridIcon, MenuIcon, PlotIcon, PlusIcon } from './icons'
import { InlineName } from './InlineName'
import { MOD, Menu, Tooltip, useDismiss } from './ui'

/** Height of the tab bar; everything else sits below it (see App). */
export const TAB_BAR_H = 40

const RAISED_TAB = 'bg-ui-surface-raised rounded-lg [box-shadow:#0000001F_0px_0px_0.5px,#00000014_0px_1px_3px]'

/* ---------- Keyboard shortcuts ---------- */

/**
 * Ctrl/Cmd+T new tab, Ctrl/Cmd+W close, Ctrl+Tab / Ctrl+Shift+Tab next / previous, Ctrl/Cmd+1…9 jump.
 * Browsers keep some of these for their own tabs (Chrome never passes Ctrl+T / Ctrl+W / Ctrl+Tab to
 * a page), so they only reach the app where the browser allows it, e.g. an installed app window.
 */
function useTabShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return
      const s = useApp.getState()
      if (e.key === 'Tab' && e.ctrlKey) {
        e.preventDefault()
        s.cycleTab(e.shiftKey ? -1 : 1)
        return
      }
      if (e.shiftKey) return
      const key = e.key.toLowerCase()
      if (key === 't') {
        e.preventDefault()
        s.newAnalysis()
      } else if (key === 'w' && s.activeTabId !== DASHBOARD) {
        e.preventDefault()
        s.closeTab(s.activeTabId)
      } else if (/^[1-9]$/.test(e.key)) {
        e.preventDefault()
        s.jumpTab(Number(e.key))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

/* ---------- Pieces ---------- */

function AppMenu() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setOpen(false), [])
  useDismiss(ref, open, close)
  const activeTabId = useApp((s) => s.activeTabId)
  const { newAnalysis, activate, closeTab } = useApp.getState()
  const run = (fn: () => void) => () => {
    fn()
    close()
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="Menu"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center justify-center size-8 rounded-lg shrink-0 cursor-pointer hover:bg-ui-border"
      >
        <MenuIcon />
      </button>
      {open && (
        <Menu
          label="Menu"
          className="top-full left-0 mt-1"
          items={[
            { label: 'New analysis', shortcut: `${MOD} T`, onSelect: run(newAnalysis) },
            { label: 'Dashboard', onSelect: run(() => activate(DASHBOARD)) },
            ...(activeTabId !== DASHBOARD ? [{ label: 'Close tab', shortcut: `${MOD} W`, onSelect: run(() => closeTab(activeTabId)) }] : []),
          ]}
        />
      )}
    </div>
  )
}

function Tab({ project, active }: { project: Project; active: boolean }) {
  const { activate, closeTab, renameProject } = useApp.getState()
  const chip = VERDICT_CHIP[project.verdict ?? 'none']
  return (
    <div
      role="tab"
      tabIndex={0}
      aria-selected={active}
      onClick={() => activate(project.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          activate(project.id)
        }
      }}
      className={`group h-8 min-w-24 max-w-[220px] flex items-center gap-1.5 pl-2.5 pr-1 shrink-0 cursor-pointer text-[13px]/4 ${
        active ? `${RAISED_TAB} text-ui-fg` : 'rounded-lg text-ui-fg-muted hover:bg-ui-border'
      }`}
    >
      <span
        className="rounded-full shrink-0 size-1.5"
        style={{ backgroundColor: chip.dot }}
        title={project.verdict ? chip.label : 'Not analysed yet'}
      />
      <PlotIcon size={14} color={active ? 'var(--ui-fg)' : 'var(--ui-fg-muted)'} />
      <InlineName value={project.name} onRename={(name) => renameProject(project.id, name)} className="min-w-0 grow" />
      <button
        type="button"
        aria-label={`Close ${project.name}`}
        title="Close tab"
        onClick={(e) => {
          e.stopPropagation()
          closeTab(project.id)
        }}
        className="flex items-center justify-center size-5 rounded-[5px] shrink-0 cursor-pointer hover:bg-ui-track"
      >
        <CloseIcon size={11} color={active ? 'var(--ui-icon)' : 'var(--ui-fg-muted)'} />
      </button>
    </div>
  )
}

/* ---------- Tab bar ---------- */

export function TabBar() {
  const projects = useApp((s) => s.projects)
  const openTabIds = useApp((s) => s.openTabIds)
  const activeTabId = useApp((s) => s.activeTabId)
  const { activate, newAnalysis } = useApp.getState()
  const onDashboard = activeTabId === DASHBOARD

  useTabShortcuts()

  return (
    <header
      className="[font-synthesis:none] fixed z-[60] inset-x-0 top-0 flex items-center gap-1 px-1 bg-[#ECECEC] border-b border-b-ui-border antialiased"
      style={{ height: TAB_BAR_H }}
    >
      <AppMenu />

      <button
        type="button"
        aria-current={onDashboard ? 'page' : undefined}
        onClick={() => activate(DASHBOARD)}
        className={`h-8 flex items-center gap-1.5 px-2 rounded-lg shrink-0 text-[13px]/4 cursor-pointer hover:bg-ui-border ${
          onDashboard ? 'text-ui-fg font-medium' : 'text-ui-fg-muted'
        }`}
      >
        <GridIcon color={onDashboard ? 'var(--ui-fg)' : 'var(--ui-fg-muted)'} />
        Dashboard
      </button>

      <div className="w-px h-5 mx-1 shrink-0 bg-ui-divider" />

      <div role="tablist" aria-label="Open analyses" className="flex items-center gap-1 min-w-0 overflow-x-auto [scrollbar-width:none]">
        {openTabIds.map((id) => projects[id] && <Tab key={id} project={projects[id]} active={id === activeTabId} />)}
      </div>

      <div className="relative group shrink-0">
        <button
          type="button"
          aria-label="New analysis"
          onClick={newAnalysis}
          className="flex items-center justify-center size-8 rounded-lg cursor-pointer hover:bg-ui-border"
        >
          <PlusIcon size={16} />
        </button>
        <Tooltip label="New analysis" shortcut={`${MOD} T`} side="bottom" />
      </div>

      <div className="grow" />
    </header>
  )
}
