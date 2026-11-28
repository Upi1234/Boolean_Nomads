import { useEffect, type CSSProperties } from 'react'
import { DASHBOARD, useApp } from './store'
import { MapView } from './components/MapView'
import { TopLeftBar } from './components/TopLeftBar'
import { TopRightBar } from './components/TopRightBar'
import { LeftPanel, LEFT_PANEL_W } from './components/LeftPanel'
import { Toolbar } from './components/Toolbar'
import { HelpButton } from './components/HelpButton'
import { SearchPanel } from './components/SearchBox'
import { CoverageBanner } from './components/CoverageBanner'
import { AnalysisFlow, isReportStage } from './components/analysis/AnalysisFlow'
import { TabBar, TAB_BAR_H } from './components/TabBar'
import { Dashboard } from './components/Dashboard'
import { useHashRoute } from './lib/route'
import { mapHandle } from './lib/mapHandle'

export default function App() {
  const onDashboard = useApp((s) => s.activeTabId === DASHBOARD)
  // The Land report (analysis stages 3–4) takes the left edge: no left column or project card then.
  const reportOpen = useApp((s) => isReportStage(s.analysis.stage))
  const leftOpen = useApp((s) => s.leftOpen) && !reportOpen && !onDashboard
  const mapLeft = leftOpen ? LEFT_PANEL_W : 0

  useHashRoute()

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
      <TabBar />

      {/* Everything below the tab bar. The transform makes this box the containing block for
          the `fixed` bars and panels inside, so their top/left offsets start under the tab bar.
          --map-left lets centred controls (toolbar, coverage banner) stay centred over the map. */}
      <div
        className="fixed inset-x-0 bottom-0 z-0 [transform:translateZ(0)]"
        style={{ top: TAB_BAR_H, '--map-left': `${mapLeft}px` } as CSSProperties}
      >
        {/* Full-size map; starts after the left column when it is open, sliding with it.
            Kept alive (hidden) on the Dashboard so switching back is instant. */}
        <main
          className={`fixed inset-y-0 right-0 bg-[#E5E7EB] transition-[left] duration-200 ease-out motion-reduce:transition-none ${onDashboard ? 'invisible' : ''}`}
          style={{ left: mapLeft }}
          onTransitionEnd={(e) => {
            if (e.target === e.currentTarget) mapHandle.current?.resize()
          }}
        >
          <MapView />
        </main>

        {onDashboard ? (
          <Dashboard />
        ) : (
          <>
            {!reportOpen && <LeftPanel open={leftOpen} />}
            {/* The floating project card becomes the column's header while the column is open. */}
            {!reportOpen && !leftOpen && <TopLeftBar />}

            <SearchPanel />
            <CoverageBanner />

            <AnalysisFlow />

            <TopRightBar />
            <Toolbar />
            <HelpButton />
          </>
        )}
      </div>
    </>
  )
}
