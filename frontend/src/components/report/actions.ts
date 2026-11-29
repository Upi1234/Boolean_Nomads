import { useApp, type Report } from '../../store'
import { buildReportData, reportFileName } from '../../data/reportData'
import { capturePlotSnapshot } from '../../lib/snapshot'

/** Report document data from the live store (active project, its comments). */
export function reportDataFor(r: Report) {
  const s = useApp.getState()
  return buildReportData(r, s.projects[s.activeTabId], s.messages, s.resolved)
}

/** Takes the map snapshot for a report that has none yet (reports made before snapshots). */
export async function ensureSnapshot(r: Report) {
  if (r.snapshot !== undefined) return
  const url = await capturePlotSnapshot(r.vertices)
  useApp.getState().setReportSnapshot(r.id, url)
}

/** Builds the PDF and saves it. The PDF library loads on first use. */
export async function downloadReportPdf(id: string) {
  const r = useApp.getState().reports.find((x) => x.id === id)
  if (!r || r.status !== 'done') return
  await ensureSnapshot(r)
  const fresh = useApp.getState().reports.find((x) => x.id === id) ?? r
  const { renderReportPdf, downloadBlob } = await import('./pdf')
  downloadBlob(await renderReportPdf(reportDataFor(fresh)), reportFileName(fresh))
}
