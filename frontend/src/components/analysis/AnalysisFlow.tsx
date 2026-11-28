import { useEffect } from 'react'
import { isTyping, useApp } from '../../store'
import { DefinePlotCard } from './DefinePlotCard'
import { StartAnalysisCard } from './StartAnalysisCard'
import { ConfigurePanel } from './ConfigurePanel'
import { ReportPanel } from './ReportPanel'
import { DetailPanel } from './DetailPanel'

/** One card resolves every ~700 ms (mock data); results open a beat after the last. */
const RESOLVE_MS = 700
const RESULTS_DELAY_MS = 500

/** Panels for the analysis stages (start card + four boards). Map-side pieces live in MapView. */
export function AnalysisFlow() {
  const stage = useApp((s) => s.analysis.stage)
  const resolved = useApp((s) => s.analysis.resolved)
  const total = useApp((s) => s.analysis.queue.length)

  useEffect(() => {
    if (stage !== 'generating') return
    const { resolveNext, showResults } = useApp.getState()
    if (resolved >= total) {
      const t = setTimeout(showResults, RESULTS_DELAY_MS)
      return () => clearTimeout(t)
    }
    const t = setTimeout(resolveNext, RESOLVE_MS)
    return () => clearTimeout(t)
  }, [stage, resolved, total])

  // Escape ends the flow (back to Select). The start card handles its own Escape.
  useEffect(() => {
    if (stage === null || stage === 'start') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || isTyping(e.target)) return
      e.preventDefault()
      useApp.getState().exitAnalysis()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [stage])

  return (
    <>
      {/* Handles its own presence, so it can animate out. */}
      <StartAnalysisCard />
      <StagePanel stage={stage} />
    </>
  )
}

function StagePanel({ stage }: { stage: ReturnType<typeof useApp.getState>['analysis']['stage'] }) {
  switch (stage) {
    case 'drawing':
      return <DefinePlotCard />
    case 'configure':
      return <ConfigurePanel />
    case 'generating':
      return <ReportPanel />
    case 'results':
      return (
        <>
          <ReportPanel />
          <DetailPanel />
        </>
      )
    default:
      return null
  }
}

/** Stages where the Land report replaces the top-left bar and the sidebar. */
export const isReportStage = (stage: ReturnType<typeof useApp.getState>['analysis']['stage']) => stage === 'generating' || stage === 'results'
