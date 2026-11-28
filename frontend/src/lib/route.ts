import { useEffect } from 'react'
import { DASHBOARD, useApp } from '../store'

/*
 * Hash routing: #/dashboard and #/project/:id. Hash URLs need no server fallback route,
 * so the links also work when FastAPI serves the built frontend.
 */

export function tabFromHash(hash: string): string | null {
  const m = hash.match(/^#\/project\/([^/?#]+)/)
  if (m) return decodeURIComponent(m[1])
  if (/^#\/dashboard\b/.test(hash)) return DASHBOARD
  return null
}

export const hashForTab = (id: string) => (id === DASHBOARD ? '#/dashboard' : `#/project/${encodeURIComponent(id)}`)

/** Keeps the URL and the active tab in sync, both ways. Call once, in App. */
export function useHashRoute() {
  useEffect(() => {
    const apply = () => {
      const s = useApp.getState()
      const id = tabFromHash(window.location.hash)
      if (id === null) {
        // No route yet: show the current tab's URL without adding a history entry.
        window.history.replaceState(null, '', hashForTab(s.activeTabId))
        return
      }
      if (id !== DASHBOARD && !s.projects[id]) {
        // Unknown project (deleted, or saved in another browser): fall back to the Dashboard.
        window.history.replaceState(null, '', hashForTab(DASHBOARD))
        s.activate(DASHBOARD)
        return
      }
      s.activate(id)
    }

    apply()
    window.addEventListener('hashchange', apply)
    const unsub = useApp.subscribe((s, prev) => {
      if (s.activeTabId !== prev.activeTabId && tabFromHash(window.location.hash) !== s.activeTabId) {
        window.location.hash = hashForTab(s.activeTabId)
      }
    })
    return () => {
      window.removeEventListener('hashchange', apply)
      unsub()
    }
  }, [])
}
