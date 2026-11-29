import { emptyEdits, type Project, type Report, type ReportEdits, type ThreadMessage } from '../store'
import { projectLocation } from '../lib/project'
import {
  INTENTS,
  RESULTS_ORDER,
  charById,
  formatArea,
  formatDrawnArea,
  formatLength,
  plotStats,
  verdictLevelOf,
  verdictView,
  type CharacteristicId,
  type LngLat,
  type VerdictLevel,
  type ResultStatus,
} from './analysis'

/* Everything the report PDF shows, built from a report + its project. No PDF code here, so the
   main bundle can use it; the PDF library loads only when a document is opened. */

export const STATUS_STYLE: Record<ResultStatus, { label: string; fg: string; bg: string; dot: string }> = {
  good: { label: 'Good', fg: '#1F6B3E', bg: '#DDF2E5', dot: '#2E9E5B' },
  look: { label: 'Look at', fg: '#7A5600', bg: '#FDF1CF', dot: '#E3A008' },
  flag: { label: 'Red flag', fg: '#9B1C1C', bg: '#FBE3E3', dot: '#D64545' },
  unknown: { label: 'No data', fg: '#4A4A4A', bg: '#EDEDED', dot: '#9E9E9E' },
}

/** The badge for a result. Land cover is never judged (its status stays unknown, rule 3), so when
 *  it has data it reads "Not judged" (same grey) rather than "No data". */
export function statusStyleOf(id: CharacteristicId, r: { status: ResultStatus; metric: string } | undefined) {
  const st = STATUS_STYLE[r?.status ?? 'unknown']
  return id === 'land' && r?.status === 'unknown' && r.metric !== 'No data' ? { ...st, label: 'Not judged' } : st
}

export const DISCLAIMER = 'Preliminary desk assessment — not a substitute for a topographic survey or geotechnical study.'

export interface ReportSectionData {
  id: CharacteristicId
  title: string
  status: ResultStatus
  /** The badge word: STATUS_STYLE's, or "Not judged" for land cover with data. */
  statusLabel: string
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
  /** The team's criteria this section was judged by, in words ('' on older reports). */
  criteria: string
  /** The verdict treated this characteristic as a deal-breaker. */
  dealbreaker: boolean
}

/** One row of the sources annex: a distinct source behind the shown cards' ok measurements.
 *  Only what the measurement carries; null stays an empty cell. */
export interface SourceRow {
  source: string | null
  vintage: string | null
  licence: string | null
  url: string | null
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
  /** "41.61693° N, 0.60695° E": the centre of the drawn outline (WGS84), null without one. */
  centre: string | null
  date: string
  /** The report's own id (store), shown on the cover. */
  reportId: string
  area: string
  perimeter: string
  /** The building type chosen in the configure step, null when none was set. */
  buildingType: string | null
  /** The backend's fixed label and counts; `level` picks the colour of its square. */
  verdict: { title: string; summary: string; level: VerdictLevel | 'none' }
  /** The team's criteria behind the verdict; null on reports made before criteria existed. */
  criteria: { dealbreakers: string[]; changed: boolean } | null
  /** Shown under the verdict: Locatan did not answer for part of the run, and/or the drawn
   *  outline disagrees with the stated plot area. */
  notice: string | null
  snapshot: string | null
  intro: string
  sections: ReportSectionData[]
  charts: { slope: SlopeChart | null; elevation: ElevationChart | null; utilities: UtilitiesChart | null }
  intent: { houseType: string; floors: string; footprint: string } | null
  notes: string
  comments: { author: string; meta: string; body: string }[]
  sources: SourceRow[]
}

export const reportEdits = (r: Report): ReportEdits => ({ ...emptyEdits(), ...r.edits })
export const reportTitle = (r: Report) => r.edits?.title?.trim() || r.plotName

/** "IGN Spain terrain model · 2024; ESA WorldCover · date not given" -> "IGN Spain terrain model;
 *  ESA WorldCover": the datasets a result really used. null when its line names none ("none. …",
 *  "no data returned …"). */
function datasetsOf(sourceLine: string): string | null {
  if (!sourceLine || /^(none|no data)/i.test(sourceLine)) return null
  return sourceLine
    .split('; ')
    .map((part) => part.split(' · ')[0])
    .join('; ')
}

/** "41.61693° N, 0.60695° E" (WGS84, 5 decimals: about 1 m). */
const formatCentre = ([lng, lat]: LngLat) =>
  `${Math.abs(lat).toFixed(5)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lng).toFixed(5)}° ${lng >= 0 ? 'E' : 'W'}`

/** Words like "estimate" / "to confirm" in a source mark a modelled or unconfirmed figure. */
const isEstimate = (s: string) => /estimate|to confirm/i.test(s)

/* ---------- Builder ---------- */

/** "1,025 m² stated · ≈ 3,800 m² drawn": the drawn outline is never presented as the plot. */
function areaText(report: Report, drawnM2: number | null) {
  const drawn = report.area?.drawn.value
  const drawnText = typeof drawn === 'number' ? `≈ ${formatArea(drawn)} drawn` : drawnM2 ? `${formatDrawnArea(drawnM2)} drawn` : '—'
  const stated = report.area?.stated
  return stated && typeof stated.value === 'number' ? `${formatArea(stated.value)} stated · ${drawnText}` : drawnText
}

const pdfDate = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

export function buildReportData(report: Report, project: Project | undefined, messages: ThreadMessage[], commentsResolved: boolean): ReportDocData {
  const edits = reportEdits(report)
  const stats = plotStats(report.vertices)
  const visible = RESULTS_ORDER.filter((id) => report.queue.includes(id) && !edits.hidden.includes(id))

  const sections: ReportSectionData[] = visible.map((id) => {
    const r = report.results?.[id]
    const c = charById(id)
    if (!r) {
      // No result (the run failed, or a report from before real data): an open item, no figure.
      return {
        id, title: c.title, status: 'unknown' as const, statusLabel: STATUS_STYLE.unknown.label, summary: 'No data', metric: 'No data', caption: 'not analysed',
        meaning: report.error ?? 'No result for this characteristic. Run the analysis again.', rows: [],
        source: c.source, sourceLine: 'none', estimate: false, note: edits.charNotes[id]?.trim() ?? '', criteria: '',
        dealbreaker: !!report.dealbreakers?.includes(id),
      }
    }
    return {
      id,
      title: c.title,
      status: r.status,
      statusLabel: statusStyleOf(id, r).label,
      summary: r.summary,
      metric: r.metric,
      caption: r.metricCaption,
      meaning: r.meaning,
      rows: r.rows,
      // The summary names the datasets this result used; the catalogue text only when it used none.
      source: datasetsOf(r.sourceLine.replace(/^Source:\s*/, '')) ?? c.source,
      sourceLine: r.sourceLine.replace(/^Source:\s*/, ''),
      estimate: isEstimate(r.sourceLine) || r.rows.some(([, v]) => isEstimate(v)),
      note: edits.charNotes[id]?.trim() ?? '',
      criteria: r.criteria ?? '',
      dealbreaker: !!report.dealbreakers?.includes(id),
    }
  })

  const has = (id: CharacteristicId) => visible.includes(id)
  const ch = report.charts

  // Charts only from the backend's real sample points and measurements; none when it sent none.
  const slope: SlopeChart | null = edits.charts.slope && has('terrain') && ch?.slope ? { classes: ch.slope.classes, source: ch.slope.source } : null
  const elevation: ElevationChart | null = edits.charts.elevation && has('elevation') && ch?.elevation ? ch.elevation : null
  const utilities: UtilitiesChart | null =
    edits.charts.utilities && ch?.distances && (has('electricity') || has('road') || has('flood'))
      ? { items: ch.distances.items.map((d) => ({ ...d, estimate: false })), source: ch.distances.source }
      : null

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

  const v = verdictView(report.verdict, report.error)
  // One row per distinct source of the ok measurements behind the shown cards, in report order.
  const sources = new Map<string, SourceRow>()
  for (const id of visible) {
    for (const m of report.results?.[id]?.measurements ?? []) {
      if (m.status !== 'ok') continue
      const row: SourceRow = { source: m.source || null, vintage: m.dataset_vintage || null, licence: m.licence || null, url: m.source_url || null }
      if (!row.source && !row.url) continue
      const key = JSON.stringify(row)
      if (!sources.has(key)) sources.set(key, row)
    }
  }

  return {
    title: reportTitle(report),
    projectName: project?.name ?? '',
    plotName: report.plotName,
    location: project ? projectLocation(project) : '',
    centre: stats ? formatCentre(stats.center) : null,
    date: pdfDate(report.startedAt),
    reportId: report.id,
    area: areaText(report, stats?.area ?? null),
    perimeter: stats ? formatLength(stats.perimeter) : '—',
    buildingType: houseType && houseType !== '—' ? houseType : null,
    verdict: { title: v.title, summary: v.summary, level: verdictLevelOf(report.verdict) ?? 'none' },
    criteria: report.dealbreakers
      ? {
          dealbreakers: RESULTS_ORDER.filter((id) => report.dealbreakers!.includes(id) && report.queue.includes(id)).map((id) => charById(id).title),
          changed: sections.some((x) => x.criteria.includes('(changed by the team)')),
        }
      : null,
    // Without a verdict the error is already its summary.
    notice: [report.verdict ? report.error : null, report.area?.note].filter(Boolean).join(' ') || null,
    snapshot: report.snapshot ?? null,
    intro: edits.intro.trim(),
    sections,
    charts: { slope, elevation, utilities },
    intent,
    notes: edits.notes.trim(),
    comments: commentsResolved ? [] : messages.map((m) => ({ author: m.author, meta: m.meta, body: m.body })),
    sources: [...sources.values()],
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
