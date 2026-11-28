import { TopBar } from './components/TopBar'
import { ChecksPanel } from './components/ChecksPanel'
import { RightPanel } from './components/RightPanel'
import { Toolbar } from './components/Toolbar'
import { MapView } from './components/MapView'

export default function App() {
  return (
    <div className="flex flex-col h-screen min-w-[1100px] bg-white">
      <TopBar />
      <div className="flex grow min-h-0">
        <ChecksPanel />

        {/* Map canvas */}
        <main className="relative flex-1 min-w-0 bg-[#E5E7EB]">
          <MapView />
          <Toolbar className="absolute z-10 bottom-5 left-1/2 -translate-x-1/2" />
        </main>

        <RightPanel />
      </div>
    </div>
  )
}
