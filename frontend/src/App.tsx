import { Suspense, lazy, useEffect, type CSSProperties } from 'react'
import { DASHBOARD, useApp } from './store'
import { MapView } from './components/MapView'
import { TopLeftBar } from './components/TopLeftBar'
import { TopRightBar } from './components/TopRightBar'
import { LeftPanel } from './components/LeftPanel'
import { Toolbar } from './components/Toolbar'
import { BasemapSwitcher } from './components/BasemapSwitcher'
import { SearchPanel } from './components/SearchBox'
import { CoverageBanner } from './components/CoverageBanner'
import { AnalysisFlow } from './components/analysis/AnalysisFlow'
import { TabBar, TAB_BAR_H } from './components/TabBar'
import { Dashboard } from './components/Dashboard'
import { useHashRoute } from './lib/route'
import { LEFT_PANEL_W } from './lib/mapHandle'

// The report viewer pulls in the PDF library: loaded the first time a report is opened.
const ReportViewer = lazy(() => import('./components/report/ReportViewer'))

export default function App() {
  const onDashboard = useApp((s) => s.activeTabId === DASHBOARD)
  // One left column: map contents and the reports both live in it.
  const leftOpen = useApp((s) => s.leftOpen) && !onDashboard
  const mapLeft = leftOpen ? LEFT_PANEL_W : 0
  const viewerOpen = useApp((s) => s.viewer !== null) && !onDashboard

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
        {/* Full-size map, always full width: the open column covers its left edge and the map's
            left padding keeps the view centred beside it (MapView). Kept alive (hidden) on the
            Dashboard so switching back is instant. */}
        <main className={`fixed inset-0 bg-[#E5E7EB] ${onDashboard ? 'invisible' : ''}`}>
          <MapView />
        </main>

        {onDashboard ? (
          <Dashboard />
        ) : (
          <>
            <LeftPanel open={leftOpen} />
            {/* The floating project card becomes the column's header while the column is open. */}
            {!leftOpen && <TopLeftBar />}

            <SearchPanel />
            <CoverageBanner />

            <AnalysisFlow />

            <TopRightBar />
            <Toolbar />
            <BasemapSwitcher />
          </>
        )}
      </div>

      {/* Outside the transformed box above, so the modal covers the whole window. */}
      {viewerOpen && (
        <Suspense fallback={null}>
          <ReportViewer />
        </Suspense>
      )}
    </>
  )
}
