import { TopBar } from './components/TopBar'
import { ChecksPanel } from './components/ChecksPanel'
import { RightPanel } from './components/RightPanel'
import { Toolbar } from './components/Toolbar'
import { MapView } from './components/MapView'
import { SearchBox } from './components/SearchBox'
import { CoverageBanner } from './components/CoverageBanner'

export default function App() {
  return (
    <div className="flex flex-col h-screen min-w-[1100px] bg-white">
      <TopBar />
      <div className="flex grow min-h-0">
        <ChecksPanel />

        {/* Map canvas */}
        <main className="relative flex-1 min-w-0 bg-[#E5E7EB]">
          <MapView />
          {/* Top-left column; leaves room for the map controls on the right. */}
          <div className="absolute z-20 top-3 left-3 right-16 flex flex-col items-start gap-2 pointer-events-none">
            <SearchBox className="w-[360px] max-w-full pointer-events-auto" />
            <CoverageBanner className="max-w-[360px] pointer-events-auto" />
          </div>
          <Toolbar className="absolute z-10 bottom-5 left-1/2 -translate-x-1/2" />
        </main>

        <RightPanel />
      </div>
    </div>
  )
}
