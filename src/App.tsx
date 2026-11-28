import { TopBar } from './components/TopBar'
import { ChecksPanel } from './components/ChecksPanel'
import { RightPanel } from './components/RightPanel'
import { Toolbar } from './components/Toolbar'

export default function App() {
  return (
    <div className="flex flex-col h-screen min-w-[1100px] bg-white">
      <TopBar />
      <div className="flex grow min-h-0">
        <ChecksPanel />

        {/* Map canvas — placeholder for now */}
        <main className="relative flex-1 min-w-0 bg-[#E5E7EB]">
          <Toolbar className="absolute bottom-5 left-1/2 -translate-x-1/2" />
        </main>

        <RightPanel />
      </div>
    </div>
  )
}
