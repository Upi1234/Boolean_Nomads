import type { ReactNode } from 'react'
import { Circle, Document, Image, Page, Rect, StyleSheet, Svg, Line, Text, View, pdf } from '@react-pdf/renderer'
import {
  DISCLAIMER,
  STATUS_STYLE,
  type ElevationChart,
  type ReportDocData,
  type ReportSectionData,
  type SlopeChart,
  type UtilitiesChart,
} from '../../data/reportData'
import type { ResultStatus } from '../../data/analysis'

/* The report document (A4), built with @react-pdf/renderer. Loaded lazily: this module pulls in
   the PDF library. Uses the built-in Helvetica, so no font has to be fetched. */

/** Helvetica only covers Latin-1 (+ a few typographic marks): swap or drop anything else. */
function t(s: string) {
  return s
    .replace(/≈\s?/g, '~')
    .replace(/[≤]/g, '<=')
    .replace(/[≥]/g, '>=')
    .replace(/[→]/g, '->')
    .replace(/[^\u0000-ÿ‘’“”–—•…€·]/g, '')
}

const INK = '#1A1A1A'
const MUTED = '#8C8C8C'
const SECONDARY = '#5C5C5C'
const HAIRLINE = '#E2E2E2'
const PANEL = '#F3F3F3'

const s = StyleSheet.create({
  page: { paddingTop: 40, paddingBottom: 64, paddingHorizontal: 44, fontFamily: 'Helvetica', fontSize: 9.5, color: INK, lineHeight: 1.4 },
  eyebrow: { fontSize: 7.5, letterSpacing: 1.2, color: MUTED, fontFamily: 'Helvetica-Bold', marginBottom: 6 },
  title: { fontSize: 22, fontFamily: 'Helvetica-Bold', lineHeight: 1.15 },
  subtitle: { fontSize: 11, color: SECONDARY, marginTop: 4 },
  metaRow: { flexDirection: 'row', marginTop: 16, borderTopWidth: 1, borderTopColor: HAIRLINE, borderBottomWidth: 1, borderBottomColor: HAIRLINE },
  metaCell: { flexGrow: 1, flexBasis: 0, paddingVertical: 8, paddingRight: 8 },
  metaLabel: { fontSize: 7.5, color: MUTED, marginBottom: 2 },
  metaValue: { fontSize: 10, fontFamily: 'Helvetica-Bold' },
  verdict: { flexDirection: 'row', alignItems: 'center', marginTop: 14, padding: 12, borderRadius: 6 },
  verdictDot: { width: 10, height: 10, borderRadius: 5, marginRight: 10 },
  verdictTitle: { fontSize: 12, fontFamily: 'Helvetica-Bold' },
  verdictSummary: { fontSize: 9, color: SECONDARY, marginTop: 1 },
  // Locatan did not answer for part of the run, or the drawn and stated areas disagree.
  notice: { marginTop: 8, padding: 8, borderRadius: 6, backgroundColor: '#FDF1CF', color: '#7A5600', fontSize: 8.5 },
  criteriaNote: { marginTop: 6, fontSize: 8.5, color: SECONDARY },
  // The snapshot is 640×360 (16:9) and the text column is 507pt wide.
  snapshot: { marginTop: 14, width: 507, height: 285, borderRadius: 6 },
  snapshotEmpty: { marginTop: 14, height: 120, borderRadius: 6, backgroundColor: PANEL, alignItems: 'center', justifyContent: 'center' },
  caption: { fontSize: 7.5, color: MUTED, marginTop: 4 },
  h2: { fontSize: 13, fontFamily: 'Helvetica-Bold', marginTop: 22, marginBottom: 8 },
  h3: { fontSize: 11, fontFamily: 'Helvetica-Bold' },
  body: { fontSize: 9.5, color: '#3D3D3D' },
  th: { fontSize: 7.5, color: MUTED, fontFamily: 'Helvetica-Bold' },
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: HAIRLINE },
  pill: { borderRadius: 3, paddingTop: 3, paddingBottom: 2, paddingHorizontal: 6, alignSelf: 'flex-start' },
  pillText: { fontSize: 7.5, fontFamily: 'Helvetica-Bold', lineHeight: 1 },
  section: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: HAIRLINE },
  metric: { fontSize: 24, fontFamily: 'Helvetica-Bold', marginTop: 8, lineHeight: 1.1 },
  box: { marginTop: 8, padding: 10, borderRadius: 6, backgroundColor: PANEL },
  boxLabel: { fontSize: 8, fontFamily: 'Helvetica-Bold', marginBottom: 3 },
  kv: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: '#EFEFEF' },
  source: { fontSize: 7.5, color: MUTED, marginTop: 6 },
  estimate: { fontSize: 7, lineHeight: 1, color: '#7A5600', backgroundColor: '#FDF1CF', borderRadius: 2, paddingHorizontal: 4, paddingTop: 2.5, paddingBottom: 1.5, marginLeft: 6 },
  // Anchored from the top: A4 is 841.9pt tall (`bottom` misplaces fixed nodes in react-pdf).
  footer: { position: 'absolute', left: 44, right: 44, top: 798, flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: HAIRLINE, paddingTop: 6 },
  footerText: { fontSize: 7, color: MUTED },
})

function Pill({ status, label }: { status: ResultStatus; label: string }) {
  const st = STATUS_STYLE[status]
  return (
    <View style={[s.pill, { backgroundColor: st.bg }]}>
      <Text style={[s.pillText, { color: st.fg }]}>{label}</Text>
    </View>
  )
}

function EstimateTag() {
  return <Text style={s.estimate}>estimate</Text>
}

/* ---------- Cover ---------- */

function Cover({ d }: { d: ReportDocData }) {
  const meta: [string, string][] = [
    ['Location', d.location],
    ['Date', d.date],
    ['Area', d.area],
    ['Perimeter', d.perimeter],
  ]
  return (
    <View>
      <Text style={s.eyebrow}>SITE ASSESSMENT REPORT</Text>
      <Text style={s.title}>{t(d.title)}</Text>
      <Text style={s.subtitle}>{t([d.projectName, d.plotName].filter(Boolean).join('  ·  '))}</Text>
      <View style={s.metaRow}>
        {meta.map(([label, value]) => (
          <View key={label} style={s.metaCell}>
            <Text style={s.metaLabel}>{label}</Text>
            <Text style={s.metaValue}>{t(value)}</Text>
          </View>
        ))}
      </View>
      <View style={[s.verdict, { backgroundColor: d.verdict.tint }]}>
        <View style={[s.verdictDot, { backgroundColor: d.verdict.dot }]} />
        <View>
          <Text style={s.verdictTitle}>{d.verdict.title}</Text>
          <Text style={s.verdictSummary}>{t(d.verdict.summary)}</Text>
        </View>
      </View>
      {d.criteria && (
        <Text style={s.criteriaNote}>
          {t(
            `${d.criteria.dealbreakers.length ? `Deal-breakers chosen by the team: ${d.criteria.dealbreakers.join(', ')}.` : 'The team chose no deal-breakers.'} ` +
              `${d.criteria.changed ? 'Some thresholds were changed by the team (marked in each section). ' : ''}` +
              'The thresholds and deal-breakers are the team’s own criteria, not planning or legal rules.',
          )}
        </Text>
      )}
      {d.notice && <Text style={s.notice}>{t(d.notice)}</Text>}
      {d.snapshot ? (
        <>
          <Image src={d.snapshot} style={s.snapshot} />
          <Text style={s.caption}>Plot outline on imagery (Esri, Maxar, Earthstar Geographics) or OpenStreetMap, captured when the report was generated.</Text>
        </>
      ) : (
        <View style={s.snapshotEmpty}>
          <Text style={{ fontSize: 9, color: MUTED }}>Map snapshot not available</Text>
        </View>
      )}
      {d.intro ? (
        <View>
          <Text style={s.h2}>Introduction</Text>
          <Text style={s.body}>{t(d.intro)}</Text>
        </View>
      ) : null}
    </View>
  )
}

/* ---------- Summary table ---------- */

function SummaryTable({ sections }: { sections: ReportSectionData[] }) {
  if (!sections.length) return null
  return (
    <View>
      <Text style={s.h2}>Summary</Text>
      <View style={[s.tr, { paddingTop: 0 }]}>
        <Text style={[s.th, { width: '26%' }]}>CHARACTERISTIC</Text>
        <Text style={[s.th, { width: '34%' }]}>RESULT</Text>
        <Text style={[s.th, { width: '14%' }]}>STATUS</Text>
        <Text style={[s.th, { width: '26%' }]}>SOURCE</Text>
      </View>
      {sections.map((x) => (
        <View key={x.id} style={s.tr} wrap={false}>
          <Text style={{ width: '26%', fontFamily: 'Helvetica-Bold', paddingRight: 6 }}>{x.title}</Text>
          <Text style={{ width: '34%', paddingRight: 6 }}>{t(x.summary)}</Text>
          <View style={{ width: '14%' }}>
            <Pill status={x.status} label={x.statusLabel} />
          </View>
          <Text style={{ width: '26%', fontSize: 8, color: SECONDARY }}>{t(x.source)}</Text>
        </View>
      ))}
    </View>
  )
}

/* ---------- One section per characteristic ---------- */

function Section({ x }: { x: ReportSectionData }) {
  return (
    <View style={s.section} wrap={false}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={s.h3}>{x.title}</Text>
        <Pill status={x.status} label={x.statusLabel} />
      </View>
      <Text style={s.metric}>{t(x.metric)}</Text>
      <Text style={{ fontSize: 9, color: SECONDARY }}>{t(x.caption)}</Text>
      <View style={s.box}>
        <Text style={s.boxLabel}>What this means for building a house</Text>
        <Text style={s.body}>{t(x.meaning)}</Text>
      </View>
      <View style={{ marginTop: 8 }}>
        {x.rows.map(([k, v]) => (
          <View key={k} style={s.kv}>
            <Text style={{ color: SECONDARY }}>{t(k)}</Text>
            <Text style={{ fontFamily: 'Helvetica-Bold' }}>{t(v)}</Text>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text style={s.source}>Source: {t(x.sourceLine)}</Text>
        {x.estimate ? (
          <View style={{ marginTop: 6 }}>
            <EstimateTag />
          </View>
        ) : null}
      </View>
      {x.criteria ? (
        <View style={{ marginTop: 6 }}>
          <Text style={{ fontSize: 8, color: SECONDARY }}>
            <Text style={{ fontFamily: 'Helvetica-Bold' }}>Team criteria (not a legal rule): </Text>
            {t(x.criteria)}
          </Text>
        </View>
      ) : null}
      {x.note ? (
        <View style={[s.box, { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: HAIRLINE }]}>
          <Text style={s.boxLabel}>Team note</Text>
          <Text style={s.body}>{t(x.note)}</Text>
        </View>
      ) : null}
    </View>
  )
}

/* ---------- Charts (SVG shapes; labels are regular text around them) ---------- */

const BAR_W = 300

/** Charts are drawn from the analysis' own sample points and cited measurements (backend), so
 *  they carry no "estimate" tag; a chart without real data is not drawn at all. */
function ChartFrame({ title, source, children }: { title: string; source: string; children: ReactNode }) {
  return (
    <View style={{ marginTop: 14 }} wrap={false}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
        <Text style={s.h3}>{title}</Text>
      </View>
      {children}
      <Text style={s.source}>Source: {t(source)}</Text>
    </View>
  )
}

function SlopeBars({ c }: { c: SlopeChart }) {
  return (
    <ChartFrame title="Slope classes · % of sample points" source={c.source}>
      {c.classes.map((k) => (
        <View key={k.label} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 5 }}>
          <Text style={{ width: 60, fontSize: 8.5, color: SECONDARY }}>{t(k.label)}</Text>
          <Svg width={BAR_W} height={12}>
            <Rect x={0} y={0} width={BAR_W} height={12} fill="#EEEEEE" />
            <Rect x={0} y={0} width={(BAR_W * k.pct) / 100} height={12} fill={k.color} />
          </Svg>
          <Text style={{ marginLeft: 8, fontSize: 8.5, fontFamily: 'Helvetica-Bold' }}>{k.pct}%</Text>
        </View>
      ))}
    </ChartFrame>
  )
}

function ElevationProfile({ c }: { c: ElevationChart }) {
  const W = 420
  const H = 130
  const pad = 4
  const lo = c.min - 2
  const hi = c.max + 2
  // One dot per sample point: they are scattered over the plot, so a line through them would draw
  // slopes and cliffs that are not in the terrain.
  const x = (d: number) => pad + ((W - pad * 2 - 24) * d) / (c.length || 1)
  const y = (h: number) => pad + (H - pad * 2) * (1 - (h - lo) / (hi - lo))
  return (
    <ChartFrame title="Elevation of the sample points" source={c.source}>
      <View style={{ flexDirection: 'row' }}>
        {/* Height axis labels */}
        <View style={{ width: 44, height: H, justifyContent: 'space-between', paddingVertical: 2 }}>
          <Text style={{ fontSize: 7.5, color: MUTED }}>{c.max} m</Text>
          <Text style={{ fontSize: 7.5, color: MUTED }}>{c.min} m</Text>
        </View>
        <View>
          <Svg width={W} height={H}>
            <Line x1={pad} y1={y(c.max)} x2={W - pad} y2={y(c.max)} stroke={HAIRLINE} strokeWidth={0.75} strokeDasharray="3 3" />
            <Line x1={pad} y1={y(c.min)} x2={W - pad} y2={y(c.min)} stroke={HAIRLINE} strokeWidth={0.75} strokeDasharray="3 3" />
            {c.points.map(([d, h], i) => (
              <Circle key={i} cx={x(d)} cy={y(h)} r={2.6} fill={INK} />
            ))}
            {/* Height difference bracket at the right edge */}
            <Line x1={W - 14} y1={y(c.max)} x2={W - 14} y2={y(c.min)} stroke={SECONDARY} strokeWidth={0.75} />
            <Line x1={W - 18} y1={y(c.max)} x2={W - 10} y2={y(c.max)} stroke={SECONDARY} strokeWidth={0.75} />
            <Line x1={W - 18} y1={y(c.min)} x2={W - 10} y2={y(c.min)} stroke={SECONDARY} strokeWidth={0.75} />
          </Svg>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
            <Text style={{ fontSize: 7.5, color: MUTED }}>0 m</Text>
            <Text style={{ fontSize: 7.5, color: MUTED }}>{c.length} m along the line from the lowest to the highest point</Text>
          </View>
        </View>
      </View>
      <Text style={s.caption}>Each dot is a sample point, placed by its distance along that line.</Text>
      <Text style={{ marginTop: 6, fontSize: 9, fontFamily: 'Helvetica-Bold' }}>
        Height difference: {(c.max - c.min).toFixed(1)} m ({c.min}–{c.max} m)
      </Text>
    </ChartFrame>
  )
}

function UtilityBars({ c }: { c: UtilitiesChart }) {
  // Square-root scale, so 6 m and 900 m both stay readable.
  const top = Math.sqrt(Math.max(...c.items.map((i) => i.metres)))
  const fmt = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`)
  return (
    <ChartFrame title="Distances" source={c.source}>
      {c.items.map((k) => (
        <View key={k.label} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 5 }}>
          <Text style={{ width: 90, fontSize: 8.5, color: SECONDARY }}>{k.label}</Text>
          <Svg width={BAR_W - 30} height={10}>
            <Rect x={0} y={0} width={BAR_W - 30} height={10} fill="#EEEEEE" />
            <Rect x={0} y={0} width={Math.max(3, ((BAR_W - 30) * Math.sqrt(k.metres)) / top)} height={10} fill="#3D3D3D" />
          </Svg>
          <Text style={{ marginLeft: 8, fontSize: 8.5, fontFamily: 'Helvetica-Bold' }}>{fmt(k.metres)}</Text>
        </View>
      ))}
      <Text style={s.caption}>Straight-line distances; bar length on a square-root scale.</Text>
    </ChartFrame>
  )
}

/* ---------- Document ---------- */

export function ReportDocument({ d }: { d: ReportDocData }) {
  const { slope, elevation, utilities } = d.charts
  const anyChart = slope || elevation || utilities
  return (
    <Document title={t(d.title)} author="Smart valley" subject="Preliminary site assessment">
      <Page size="A4" style={s.page}>
        {/* Footer on every page (fixed, first child so it repeats on each page). */}
        <View style={s.footer} fixed>
          <Text style={[s.footerText, { maxWidth: '80%' }]}>{t(DISCLAIMER)}</Text>
          <Text style={s.footerText} render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
        <Cover d={d} />
        <SummaryTable sections={d.sections} />

        {/* No forced page break (it left page 2 nearly empty); a heading never ends a page alone. */}
        {d.sections.length ? (
          <Text style={s.h2} minPresenceAhead={160}>
            Characteristics
          </Text>
        ) : null}
        {d.sections.map((x) => (
          <Section key={x.id} x={x} />
        ))}

        {anyChart ? (
          <Text style={s.h2} minPresenceAhead={160}>
            Charts
          </Text>
        ) : null}
        {slope ? <SlopeBars c={slope} /> : null}
        {elevation ? <ElevationProfile c={elevation} /> : null}
        {utilities ? <UtilityBars c={utilities} /> : null}

        {d.intent ? (
          <View wrap={false}>
            <Text style={s.h2}>Building intent</Text>
            <View style={s.metaRow}>
              {(
                [
                  ['House type', d.intent.houseType],
                  ['Floors', d.intent.floors],
                  ['Approximate footprint', d.intent.footprint],
                ] as const
              ).map(([label, value]) => (
                <View key={label} style={s.metaCell}>
                  <Text style={s.metaLabel}>{label}</Text>
                  <Text style={s.metaValue}>{t(value)}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        <View>
          <Text style={s.h2}>Notes</Text>
          <Text style={s.body}>{d.notes ? t(d.notes) : 'No team notes for this report.'}</Text>
          {d.comments.length ? (
            <View style={{ marginTop: 10 }}>
              <Text style={s.boxLabel}>Open comments on the plot</Text>
              {d.comments.map((c, i) => (
                <View key={i} style={s.kv} wrap={false}>
                  <Text style={{ width: 90, fontFamily: 'Helvetica-Bold' }}>{t(c.author)}</Text>
                  <Text style={{ flexGrow: 1, flexBasis: 0, color: '#3D3D3D' }}>{t(c.body)}</Text>
                  <Text style={{ width: 70, textAlign: 'right', fontSize: 7.5, color: MUTED }}>{t(c.meta)}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>

        <View wrap={false}>
          <Text style={s.h2}>Sources</Text>
          {d.sources.map((src) => (
            <Text key={src} style={{ fontSize: 8.5, color: SECONDARY, marginBottom: 2 }}>
              •  {t(src)}
            </Text>
          ))}
          {d.sections.some((x) => x.estimate) ? (
            <Text style={[s.caption, { marginTop: 6 }]}>
              Figures marked “estimate” are modelled or not yet confirmed and should be checked on site.
            </Text>
          ) : null}
        </View>
      </Page>
    </Document>
  )
}

export function renderReportPdf(d: ReportDocData): Promise<Blob> {
  return pdf(<ReportDocument d={d} />).toBlob()
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
