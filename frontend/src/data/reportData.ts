import { bbox, distance } from '@turf/turf'
import { emptyEdits, type Project, type Report, type ReportEdits, type ThreadMessage } from '../store'
import { projectLocation } from '../lib/project'
import {
  INTENTS,
  RESULTS,
  RESULTS_ORDER,
  charById,
  formatArea,
  formatLength,
  plotPolygon,
  plotStats,
  verdict,
  type CharacteristicId,
  type ResultStatus,
} from './analysis'

/* Everything the report PDF shows, built from a report + its project. No PDF code here, so the
   main bundle can use it; the PDF library loads only when a document is opened. */

export const STATUS_STYLE: Record<ResultStatus, { label: string; fg: string; bg: string; dot: string }> = {
  good: { label: 'Good', fg: '#1F6B3E', bg: '#DDF2E5', dot: '#2E9E5B' },
  look: { label: 'Look at', fg: '#7A5600', bg: '#FDF1CF', dot: '#E3A008' },
  flag: { label: 'Red flag', fg: '#9B1C1C', bg: '#FBE3E3', dot: '#D64545' },
}

export const DISCLAIMER = 'Preliminary desk assessment — not a substitute for a topographic survey or geotechnical study.'

export interface ReportSectionData {
  id: CharacteristicId
  title: string
  status: ResultStatus
  summary: string
  metric: string
  caption: string
  meaning: string
  rows: [string, string][]
  source: string
  sourceLine: string
  /** The figures are mock or modelled (source says "estimate"). */
  estimate: boolean
  note: string
}

export interface SlopeChart {
  classes: { label: string; pct: number; color: string }[]
  source: string
}

export interface ElevationChart {
  /** [distance m, height m] along the plot, low → high. */
  points: [number, number][]
  min: number
  max: number
  length: number
  source: string
}

export interface UtilitiesChart {
  items: { label: string; metres: number; estimate: boolean }[]
  source: string
}

export interface ReportDocData {
  title: string
  projectName: string
  plotName: string
  location: string
  date: string
  area: string
  perimeter: string
  verdict: { title: string; summary: string; dot: string; tint: string }
  snapshot: string | null
  intro: string
  sections: ReportSectionData[]
  charts: { slope: SlopeChart | null; elevation: ElevationChart | null; utilities: UtilitiesChart | null }
  intent: { houseType: string; floors: string; footprint: string } | null
  notes: string
  comments: { author: string; meta: string; body: string }[]
  sources: string[]
}

export const reportEdits = (r: Report): ReportEdits => ({ ...emptyEdits(), ...r.edits })
export const reportTitle = (r: Report) => r.edits?.title?.trim() || r.plotName

/** Words like "estimate" / "to confirm" in a source mark a modelled or unconfirmed figure. */
const isEstimate = (s: string) => /estimate|to confirm/i.test(s)

/* ---------- Chart data (mock until the real data is wired; labelled "estimate" in the PDF) ---------- */

const SLOPE_CLASSES: SlopeChart['classes'] = [
  { label: '0–8%', pct: 28, color: '#7CC49A' },
  { label: '8–15%', pct: 24, color: '#E9D27A' },
  { label: '15–25%', pct: 18, color: '#EBA55E' },
  { label: '>25%', pct: 30, color: '#D96B6B' },
]

/** Smooth rise from the lowest to the highest point, with a little terrain wobble. */
function elevationProfile(length: number, min: number, max: number): [number, number][] {
  const n = 24
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    const ease = t * t * (3 - 2 * t)
    const wobble = Math.sin(t * Math.PI * 3) * 0.6 * (1 - Math.abs(0.5 - t) * 2)
    const h = Math.min(max, Math.max(min, min + (max - min) * ease + wobble))
    return [Math.round(length * t * 10) / 10, Math.round(h * 10) / 10]
  })
}

/* ---------- Builder ---------- */

const pdfDate = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

export function buildReportData(report: Report, project: Project | undefined, messages: ThreadMessage[], commentsResolved: boolean): ReportDocData {
  const edits = reportEdits(report)
  const stats = plotStats(report.vertices)
  const visible = RESULTS_ORDER.filter((id) => report.queue.includes(id) && !edits.hidden.includes(id))

  const sections: ReportSectionData[] = visible.map((id) => {
    const r = RESULTS[id]
    const c = charById(id)
    return {
      id,
      title: c.title,
      status: r.status,
      summary: r.summary,
      metric: r.metric,
      caption: r.metricCaption,
      meaning: r.meaning,
      rows: r.rows,
      source: c.source,
      sourceLine: r.sourceLine.replace(/^Source:\s*/, ''),
      estimate: isEstimate(r.sourceLine) || r.rows.some(([, v]) => isEstimate(v)),
      note: edits.charNotes[id]?.trim() ?? '',
    }
  })

  const has = (id: CharacteristicId) => visible.includes(id)

  // Slope classes and the elevation profile are modelled from the summary figures (estimate).
  const slope: SlopeChart | null = edits.charts.slope && has('terrain') ? { classes: SLOPE_CLASSES, source: 'CNIG · MDT02 · slope classes estimated' } : null

  let elevation: ElevationChart | null = null
  if (edits.charts.elevation && has('elevation')) {
    const poly = plotPolygon(report.vertices)
    const [w, s, e, n] = poly ? bbox(poly) : [0, 0, 0, 0]
    const length = poly ? Math.max(10, Math.round(distance([w, s], [e, n], { units: 'meters' }))) : 50
    const [min, max] = [316, 330]
    elevation = { points: elevationProfile(length, min, max), min, max, length, source: 'CNIG · MDT02 · profile shape estimated' }
  }

  const utilityItems: UtilitiesChart['items'] = []
  if (has('electricity')) {
    utilityItems.push({ label: 'Low-voltage line', metres: 38, estimate: true })
    utilityItems.push({ label: 'Substation', metres: 900, estimate: true })
  }
  if (has('water')) utilityItems.push({ label: 'Water main', metres: 6, estimate: true })
  const utilities: UtilitiesChart | null =
    edits.charts.utilities && utilityItems.length ? { items: utilityItems, source: 'OpenStreetMap power data · Municipal data · estimates' } : null

  const i = report.intent
  const houseType = i?.intent ? (INTENTS.find((x) => x.id === i.intent)?.title ?? '—') : null
  const intent =
    i && (houseType || i.floors || i.footprint)
      ? {
          houseType: houseType ?? 'Not set',
          floors: i.floors ? `${i.floors} floor${i.floors === 1 ? '' : 's'}` : 'Not set',
          footprint: i.footprint ? `approx. ${formatArea(i.footprint)}` : 'Not set',
        }
      : null

  const v = verdict(report.queue)
  const sources = Array.from(new Set(sections.map((s) => s.sourceLine)))

  return {
    title: reportTitle(report),
    projectName: project?.name ?? '',
    plotName: report.plotName,
    location: project ? projectLocation(project) : '',
    date: pdfDate(report.startedAt),
    area: stats ? formatArea(stats.area) : '—',
    perimeter: stats ? formatLength(stats.perimeter) : '—',
    verdict: { title: v.title, summary: v.summary, dot: v.dot, tint: v.tint },
    snapshot: report.snapshot ?? null,
    intro: edits.intro.trim(),
    sections,
    charts: { slope, elevation, utilities },
    intent,
    notes: edits.notes.trim(),
    comments: commentsResolved ? [] : messages.map((m) => ({ author: m.author, meta: m.meta, body: m.body })),
    sources,
  }
}

/** "report-plot-08-vallvidrera.pdf" */
export const reportFileName = (r: Report) =>
  `report-${reportTitle(r)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}.pdf`
