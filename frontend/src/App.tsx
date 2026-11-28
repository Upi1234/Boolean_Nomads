import { useEffect } from 'react'
import { useApp } from './store'
import { MapView } from './components/MapView'
import { TopLeftBar } from './components/TopLeftBar'
import { TopRightBar } from './components/TopRightBar'
import { IconRail } from './components/IconRail'
import { LeftPanel } from './components/LeftPanel'
import { Toolbar } from './components/Toolbar'
import { HelpButton } from './components/HelpButton'
import { AnalysisFlow, isReportStage } from './components/analysis/AnalysisFlow'

/** Rail (56px) + panel (280px). */
const SIDEBAR_W = 336

export default function App() {
  // The Land report (analysis stages 3–4) takes the left edge: no sidebar or top-left bar then.
  const reportOpen = useApp((s) => isReportStage(s.analysis.stage))
  const leftOpen = useApp((s) => s.leftOpen) && !reportOpen

  // Ctrl/Cmd + \ toggles the left panel (works even while typing, like other editors).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.code === 'Backslash') {
        e.preventDefault()
        useApp.getState().toggleLeft()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      {/* Full-screen map; starts after the sidebar when it is open. */}
      <main className="fixed inset-y-0 right-0 bg-[#E5E7EB]" style={{ left: leftOpen ? SIDEBAR_W : 0 }}>
        <MapView />
      </main>

      {leftOpen ? (
        <div className="fixed z-40 inset-y-0 left-0 flex">
          <IconRail />
          <LeftPanel />
        </div>
      ) : (
        !reportOpen && <TopLeftBar />
      )}

      <AnalysisFlow />

      <TopRightBar />
      <Toolbar />
      <HelpButton />
    </>
  )
}
