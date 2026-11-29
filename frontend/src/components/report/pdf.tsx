import type { ReactNode } from 'react'
import { Circle, Document, Font, Image, Line, Page, Rect, StyleSheet, Svg, Text, View, pdf } from '@react-pdf/renderer'
import {
  DISCLAIMER,
  type ElevationChart,
  type ReportDocData,
  type ReportSectionData,
  type SlopeChart,
  type UtilitiesChart,
} from '../../data/reportData'
import type { CharacteristicId, ResultStatus, VerdictLevel } from '../../data/analysis'
import { GLOSSARY, S } from './strings'

/* The report document (A4), built with @react-pdf/renderer. Loaded lazily: this module pulls in
   the PDF library. A sober technical document: one column, hairlines, greys; the only colour is
   the small square before a status word. Every fixed string is in strings.ts; card text comes
   from the backend unchanged. */

/* ---------- Fonts: IBM Plex (OFL), served from frontend/public/fonts ---------- */

Font.register({
  family: 'Plex',
  fonts: [
    { src: '/fonts/IBMPlexSans-Regular.ttf', fontWeight: 400 },
    { src: '/fonts/IBMPlexSans-Italic.ttf', fontWeight: 400, fontStyle: 'italic' },
    { src: '/fonts/IBMPlexSans-Medium.ttf', fontWeight: 500 },
    { src: '/fonts/IBMPlexSans-SemiBold.ttf', fontWeight: 600 },
  ],
})
Font.register({ family: 'PlexMono', src: '/fonts/IBMPlexMono-Regular.ttf' })

/** No hyphenation. A URL may break after / . ? & = (with no hyphen added), so it fits its cell. */
Font.registerHyphenationCallback((w) =>
  /^https?:\/\//.test(w) ? w.split(/(?<=[/.?&=_-])/).map((string) => ({ string, hyphen: null })) : [w],
)

/** Plex covers Latin, Cyrillic and every symbol the cards use (≈ ≤ ≥ → m² · — €). Anything else
 *  (emoji, other scripts) has no glyph: drop it rather than print an empty box. */
function t(s: string) {
  return s
    .normalize('NFC')
    .replace(/[^\n -~ -ſЀ-џ‐-―‘-„†-•…‰′″‹›€™←-↓−≈≠≤≥✓]/g, '')
}

/* ---------- Page geometry (pt) and colours ---------- */

const MM = 72 / 25.4
const PAGE_H = 841.89
const M_TOP = 22 * MM
const M_SIDE = 20 * MM
/** Text column width: A4 (595.28 pt) minus the side margins. */
const TEXT_W = 595.28 - 2 * M_SIDE

const INK = '#111111'
const SECONDARY = '#555555'
const GREY = '#6B6B6B'
const RULE = '#CFCFCF'
const HEAD_FILL = '#F4F4F4'
const GRID = '#E6E6E6'
const HAIR = 0.5

/** The square before a status word: the only colour in the document. */
const STATUS_SQUARE: Record<ResultStatus, string> = { good: '#2E7D4F', look: '#B7791F', flag: '#B23A3A', unknown: '#8C8C8C' }
const VERDICT_SQUARE: Record<VerdictLevel | 'none', string> = {
  good: STATUS_SQUARE.good,
  look: STATUS_SQUARE.look,
  flag: STATUS_SQUARE.flag,
  nodata: STATUS_SQUARE.unknown,
  none: STATUS_SQUARE.unknown,
}
/** Slope classes, flattest to steepest. */
const SLOPE_RAMP = ['#BDBDBD', '#8F8F8F', '#6B6B6B', '#111111']

const s = StyleSheet.create({
  page: { paddingTop: M_TOP, paddingBottom: M_TOP, paddingHorizontal: M_SIDE, fontFamily: 'Plex', fontSize: 9.5, lineHeight: 1.45, color: INK },
  // Fixed nodes are anchored from the top: A4 is 841.9pt tall (`bottom` misplaces fixed nodes in react-pdf).
  header: { position: 'absolute', top: M_TOP - 26, left: M_SIDE, right: M_SIDE, flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: HAIR, borderBottomColor: RULE, paddingBottom: 3 },
  footer: { position: 'absolute', top: PAGE_H - M_TOP + 14, left: M_SIDE, right: M_SIDE, flexDirection: 'row', justifyContent: 'space-between' },
  small: { fontSize: 7.5, lineHeight: 1.35, color: GREY },

  eyebrow: { fontSize: 7.5, fontWeight: 600, letterSpacing: 1.4, color: SECONDARY, marginBottom: 8 },
  title: { fontSize: 22, fontWeight: 500, lineHeight: 1.2 },
  subtitle: { fontSize: 10.5, color: SECONDARY, marginTop: 4 },

  h1: { fontSize: 14, fontWeight: 600, lineHeight: 1.25, marginTop: 20, marginBottom: 4 },
  h2: { fontSize: 10.5, fontWeight: 600, lineHeight: 1.3, marginTop: 10, marginBottom: 2 },
  body: { fontSize: 9.5, lineHeight: 1.45 },
  secondary: { color: SECONDARY },
  strong: { fontWeight: 600 },
  mono: { fontFamily: 'PlexMono' },
  metric: { fontSize: 14, fontWeight: 500, lineHeight: 1.25, marginTop: 2 },
  caption: { fontSize: 7.5, lineHeight: 1.35, color: SECONDARY },

  table: { marginTop: 8 },
  tr: { flexDirection: 'row', borderBottomWidth: HAIR, borderBottomColor: RULE },
  thRow: { flexDirection: 'row', backgroundColor: HEAD_FILL, borderTopWidth: HAIR, borderTopColor: RULE, borderBottomWidth: HAIR, borderBottomColor: RULE },
  cell: { paddingVertical: 3, paddingHorizontal: 4 },
  td: { fontSize: 8.5, lineHeight: 1.35 },
  th: { fontSize: 8.5, lineHeight: 1.35, fontWeight: 600 },

  status: { flexDirection: 'row', alignItems: 'center' },
  square: { width: 5, height: 5, marginRight: 4 },

  figure: { marginTop: 10 },
  snapshotEmpty: { height: 120, borderWidth: HAIR, borderColor: RULE, alignItems: 'center', justifyContent: 'center' },
})

/* ---------- Small pieces ---------- */

function StatusWord({ color, label, size = 8.5, weight = 400 }: { color: string; label: string; size?: number; weight?: number }) {
  return (
    <View style={s.status}>
      <View style={[s.square, { backgroundColor: color }]} />
      <Text style={{ fontSize: size, fontWeight: weight, lineHeight: 1.35 }}>{label}</Text>
    </View>
  )
}

const sectionStatus = (x: ReportSectionData) => <StatusWord color={STATUS_SQUARE[x.status]} label={x.statusLabel} />

function PageHeader({ title }: { title: string }) {
  return (
    <View style={s.header} fixed>
      <Text style={[s.small, { maxWidth: '65%', maxLines: 1, textOverflow: 'ellipsis' }]}>{t(title)}</Text>
      <Text style={s.small}>{S.headerRight}</Text>
    </View>
  )
}

function PageFooter() {
  return (
    <View style={s.footer} fixed>
      <Text style={[s.small, { maxWidth: '78%' }]}>{DISCLAIMER}</Text>
      <Text style={s.small} render={({ pageNumber, totalPages }) => S.page(pageNumber, totalPages ?? pageNumber)} />
    </View>
  )
}

/** A subsection. Short ones stay whole, so a heading never ends a page alone; a long one (the
 *  team's own text) may break, its heading kept with the first lines that follow. */
function Sub({ title, children, long = false }: { title: string; children: ReactNode; long?: boolean }) {
  return (
    <View wrap={long}>
      <Text style={s.h2} minPresenceAhead={36}>
        {title}
      </Text>
      {children}
    </View>
  )
}

/** Team-written text longer than this may break across pages. */
const isLong = (text: string) => text.length > 1200

/* ---------- Tables: caption above, hairlines, header fill, rows never split ---------- */

interface Col {
  title: string
  /** Share of the text width, in %. */
  width: number
  align?: 'left' | 'right'
  mono?: boolean
}

type Cell = string | ReactNode

function TableCell({ col, cell }: { col: Col; cell: Cell }) {
  return (
    <View style={[s.cell, { width: `${col.width}%`, alignItems: col.align === 'right' ? 'flex-end' : 'flex-start' }]}>
      {typeof cell === 'string' ? (
        <Text style={[s.td, col.mono ? [s.mono, { fontSize: 7.5 }] : {}, col.align === 'right' ? { textAlign: 'right' } : {}]}>{t(cell)}</Text>
      ) : (
        cell
      )}
    </View>
  )
}

/** Short tables stay whole with their caption; long ones may break between rows, with the
 *  caption, the header and the first row kept together. */
function Table({ caption, cols, rows }: { caption: string; cols: Col[]; rows: Cell[][] }) {
  const head = (
    <View style={s.thRow}>
      {cols.map((c) => (
        <View key={c.title} style={[s.cell, { width: `${c.width}%` }]}>
          <Text style={[s.th, c.align === 'right' ? { textAlign: 'right' } : {}]}>{c.title}</Text>
        </View>
      ))}
    </View>
  )
  const row = (r: Cell[], i: number) => (
    <View key={i} style={s.tr} wrap={false}>
      {cols.map((c, j) => (
        <TableCell key={c.title} col={c} cell={r[j]} />
      ))}
    </View>
  )
  const short = rows.length <= 10
  return (
    <View style={s.table} wrap={!short}>
      <View wrap={false}>
        <Text style={[s.caption, { marginBottom: 3 }]}>{caption}</Text>
        {head}
        {rows.slice(0, 1).map(row)}
      </View>
      {rows.slice(1).map((r, i) => row(r, i + 1))}
    </View>
  )
}

/* ---------- Charts: greys, 0.5 pt axes, light gridlines; labels are text around the SVG ---------- */

const ROW_H = 16

/** Tick labels under an x axis, centred on their position. */
function XTicks({ width, ticks }: { width: number; ticks: { x: number; label: string }[] }) {
  return (
    <View style={{ width, height: 11, position: 'relative', marginTop: 2 }}>
      {ticks.map((k) => (
        <Text key={k.label} style={[s.small, { position: 'absolute', top: 0, left: k.x - 25, width: 50, textAlign: 'center' }]}>
          {k.label}
        </Text>
      ))}
    </View>
  )
}

/** Horizontal bars with a label column on the left and the value on the right. */
function BarRows({
  labelW,
  width,
  bars,
  grid,
  axis,
  ticks,
}: {
  labelW: number
  width: number
  bars: { label: string; w: number; fill: string; value: string }[]
  grid: number[]
  axis: string
  ticks: { x: number; label: string }[]
}) {
  const h = bars.length * ROW_H
  return (
    <View>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ width: labelW }}>
          {bars.map((b) => (
            <View key={b.label} style={{ height: ROW_H, justifyContent: 'center' }}>
              <Text style={[s.td, s.secondary]}>{t(b.label)}</Text>
            </View>
          ))}
        </View>
        <Svg width={width} height={h}>
          {grid.map((x) => (
            <Line key={x} x1={x} y1={0} x2={x} y2={h} stroke={GRID} strokeWidth={HAIR} />
          ))}
          {bars.map((b, i) => (
            <Rect key={b.label} x={0} y={i * ROW_H + 3.5} width={b.w} height={ROW_H - 7} fill={b.fill} />
          ))}
          <Line x1={0} y1={0} x2={0} y2={h} stroke={INK} strokeWidth={HAIR} />
          <Line x1={0} y1={h} x2={width} y2={h} stroke={INK} strokeWidth={HAIR} />
        </Svg>
        <View style={{ marginLeft: 8 }}>
          {bars.map((b) => (
            <View key={b.label} style={{ height: ROW_H, justifyContent: 'center' }}>
              <Text style={s.td}>{t(b.value)}</Text>
            </View>
          ))}
        </View>
      </View>
      <View style={{ marginLeft: labelW }}>
        <XTicks width={width} ticks={ticks} />
        <Text style={[s.small, { width, textAlign: 'center', marginTop: 1 }]}>{axis}</Text>
      </View>
    </View>
  )
}

function Figure({ caption, source, children }: { caption: string; source: string; children: ReactNode }) {
  return (
    <View style={s.figure} wrap={false}>
      {children}
      <Text style={[s.caption, { marginTop: 6 }]}>
        {caption} {t(S.figureSource(source))}
      </Text>
    </View>
  )
}

function SlopeFigure({ c, n }: { c: SlopeChart; n: number }) {
  const W = 300
  const pct = [0, 25, 50, 75, 100]
  return (
    <Figure caption={S.slopeCaption(n)} source={c.source}>
      <BarRows
        labelW={60}
        width={W}
        bars={c.classes.map((k, i) => ({ label: k.label, w: (W * k.pct) / 100, fill: SLOPE_RAMP[Math.min(i, SLOPE_RAMP.length - 1)], value: `${k.pct}%` }))}
        grid={pct.slice(1).map((p) => (W * p) / 100)}
        axis={S.slopeAxis}
        ticks={pct.map((p) => ({ x: (W * p) / 100, label: String(p) }))}
      />
    </Figure>
  )
}

function ElevationFigure({ c, n }: { c: ElevationChart; n: number }) {
  const W = 360
  const H = 130
  const pad = 6
  const lo = c.min - 2
  const hi = c.max + 2
  // One dot per sample point: they are scattered over the plot, so a line through them would draw
  // slopes and cliffs that are not in the terrain.
  const x = (d: number) => pad + ((W - pad * 2 - 24) * d) / (c.length || 1)
  const y = (h: number) => pad + (H - pad * 2) * (1 - (h - lo) / (hi - lo))
  const yTicks = c.max === c.min ? [c.max] : [c.max, c.min]
  return (
    <Figure caption={S.elevationCaption(n)} source={c.source}>
      <Text style={[s.small, { marginBottom: 3 }]}>{S.elevationAxisY}</Text>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ width: 36, height: H, position: 'relative' }}>
          {yTicks.map((v) => (
            <Text key={v} style={[s.small, { position: 'absolute', top: y(v) - 5, right: 4, textAlign: 'right' }]}>
              {String(v)}
            </Text>
          ))}
        </View>
        <View>
          <Svg width={W} height={H}>
            {yTicks.map((v) => (
              <Line key={v} x1={0} y1={y(v)} x2={W} y2={y(v)} stroke={GRID} strokeWidth={HAIR} />
            ))}
            {c.points.map(([d, h], i) => (
              <Circle key={i} cx={x(d)} cy={y(h)} r={2.4} fill={INK} />
            ))}
            {/* Height difference bracket at the right edge */}
            <Line x1={W - 14} y1={y(c.max)} x2={W - 14} y2={y(c.min)} stroke={GREY} strokeWidth={HAIR} />
            <Line x1={W - 18} y1={y(c.max)} x2={W - 10} y2={y(c.max)} stroke={GREY} strokeWidth={HAIR} />
            <Line x1={W - 18} y1={y(c.min)} x2={W - 10} y2={y(c.min)} stroke={GREY} strokeWidth={HAIR} />
            <Line x1={0} y1={0} x2={0} y2={H} stroke={INK} strokeWidth={HAIR} />
            <Line x1={0} y1={H} x2={W} y2={H} stroke={INK} strokeWidth={HAIR} />
          </Svg>
          <XTicks width={W} ticks={[{ x: x(0), label: '0' }, { x: x(c.length), label: String(c.length) }]} />
          <Text style={[s.small, { width: W, textAlign: 'center', marginTop: 1 }]}>{S.elevationAxisX}</Text>
        </View>
      </View>
      <Text style={[s.td, { marginTop: 6 }]}>{S.heightDifference((c.max - c.min).toFixed(1), c.min, c.max)}</Text>
    </Figure>
  )
}

function DistancesFigure({ c, n }: { c: UtilitiesChart; n: number }) {
  const W = 280
  // Square-root scale, so 6 m and 900 m both stay readable.
  const top = Math.sqrt(Math.max(1, ...c.items.map((i) => i.metres)))
  const px = (m: number) => (W * Math.sqrt(m)) / top
  const fmt = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`)
  const tickLabel = (m: number) => (m >= 1000 ? `${m / 1000} km` : `${m} m`)
  // Gridlines at round distances that do not crowd each other on the square-root scale.
  const ticks: { x: number; label: string }[] = [{ x: 0, label: '0' }]
  for (const m of [50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000]) {
    if (m > top * top) break
    if (px(m) - ticks[ticks.length - 1].x >= 38) ticks.push({ x: px(m), label: tickLabel(m) })
  }
  return (
    <Figure caption={S.distancesCaption(n)} source={c.source}>
      <BarRows
        labelW={96}
        width={W}
        bars={c.items.map((k) => ({ label: k.label, w: Math.max(3, px(k.metres)), fill: GREY, value: fmt(k.metres) }))}
        grid={ticks.slice(1).map((k) => k.x)}
        axis={S.distancesAxis}
        ticks={ticks}
      />
    </Figure>
  )
}

/* ---------- Numbering: tables and figures in document order ---------- */

/** The distances chart goes into the first of these sections the report shows. */
const DISTANCES_IN: CharacteristicId[] = ['electricity', 'road', 'flood']

function numbering(d: ReportDocData) {
  let table = 0
  let figure = 0
  const cover = d.snapshot ? ++figure : 0
  const results = d.sections.length ? ++table : 0
  const distancesIn = d.charts.utilities ? (d.sections.find((x) => DISTANCES_IN.includes(x.id))?.id ?? null) : null
  const perSection = new Map<CharacteristicId, { table: number; figures: { kind: 'slope' | 'elevation' | 'distances'; n: number }[] }>()
  for (const x of d.sections) {
    const tableN = x.rows.length ? ++table : 0
    const figures: { kind: 'slope' | 'elevation' | 'distances'; n: number }[] = []
    if (x.id === 'terrain' && d.charts.slope) figures.push({ kind: 'slope', n: ++figure })
    if (x.id === 'elevation' && d.charts.elevation) figures.push({ kind: 'elevation', n: ++figure })
    if (x.id === distancesIn) figures.push({ kind: 'distances', n: ++figure })
    perSection.set(x.id, { table: tableN, figures })
  }
  const intent = d.intent ? ++table : 0
  const comments = d.comments.length ? ++table : 0
  const sources = d.sources.length ? ++table : 0
  return { cover, results, perSection, intent, comments, sources }
}

/* ---------- Cover (own page) ---------- */

function KeyValue({ label, value, note, mono }: { label: string; value: string; note?: string; mono?: boolean }) {
  return (
    <View style={s.tr} wrap={false}>
      <View style={[s.cell, { width: '42%', paddingLeft: 0 }]}>
        <Text style={[s.td, s.secondary]}>{label}</Text>
      </View>
      <View style={[s.cell, { width: '58%', paddingRight: 0, alignItems: 'flex-end' }]}>
        <Text style={[s.td, { textAlign: 'right' }, mono ? s.mono : {}]}>{t(value)}</Text>
        {note ? <Text style={[s.small, { textAlign: 'right', fontStyle: 'italic' }]}>{t(note)}</Text> : null}
      </View>
    </View>
  )
}

function Cover({ d, figure }: { d: ReportDocData; figure: number }) {
  const e = d.charts.elevation
  const subtitle = [d.projectName, d.plotName].filter(Boolean).join('  ·  ')
  return (
    <View>
      <Text style={s.eyebrow}>{S.coverEyebrow}</Text>
      <Text style={s.title}>{t(d.title)}</Text>
      {subtitle ? <Text style={s.subtitle}>{t(subtitle)}</Text> : null}
      <View style={{ marginTop: 18, borderTopWidth: HAIR, borderTopColor: RULE }}>
        <KeyValue label={S.keyLocation} value={d.location || '—'} />
        {d.centre ? <KeyValue label={S.keyCentre} value={d.centre} note={S.keyCentreNote} mono /> : null}
        <KeyValue label={S.keyArea} value={d.area} />
        <KeyValue label={S.keyPerimeter} value={d.perimeter} />
        {e ? <KeyValue label={S.keyElevation} value={`${e.min}–${e.max} m`} note={e.source} /> : null}
        {d.buildingType ? <KeyValue label={S.keyBuildingType} value={d.buildingType} /> : null}
        <KeyValue label={S.keyDate} value={d.date} />
        <KeyValue label={S.keyId} value={d.reportId} mono />
      </View>
      <View style={{ marginTop: 18 }} wrap={false}>
        {d.snapshot ? (
          <>
            {/* The snapshot is 640×360 (16:9). */}
            <Image src={d.snapshot} style={{ width: TEXT_W, height: (TEXT_W * 9) / 16 }} />
            <Text style={[s.caption, { marginTop: 4 }]}>{S.snapshotCaption(figure)}</Text>
          </>
        ) : (
          <View style={s.snapshotEmpty}>
            <Text style={[s.body, { color: GREY }]}>{S.snapshotMissing}</Text>
          </View>
        )}
      </View>
    </View>
  )
}

/* ---------- 1 Summary ---------- */

function Summary({ d, table }: { d: ReportDocData; table: number }) {
  const criteria = d.criteria
    ? [d.criteria.dealbreakers.length ? S.criteriaDealbreakers(d.criteria.dealbreakers) : S.criteriaNoDealbreakers, d.criteria.changed ? S.criteriaChanged : '', S.criteriaOwn]
        .filter(Boolean)
        .join(' ')
    : null
  // Red flags, then look at, then no data; report order inside each group. Only existing text.
  const points = [
    ...d.sections.filter((x) => x.status === 'flag'),
    ...d.sections.filter((x) => x.status === 'look'),
    ...d.sections.filter((x) => x.status === 'unknown' && x.statusLabel === 'No data'),
  ].map((x) => {
    const summary = x.summary.trim().toLowerCase() === x.statusLabel.toLowerCase() ? '' : ` ${x.summary}`
    return `${x.title}${x.dealbreaker ? ` ${S.dealbreakerMark}` : ''}: ${x.statusLabel}.${summary}`
  })
  return (
    <View>
      <Text style={[s.h1, { marginTop: 0 }]} minPresenceAhead={60}>
        1 {S.summary}
      </Text>
      <View style={{ marginTop: 4 }} wrap={false}>
        <StatusWord color={VERDICT_SQUARE[d.verdict.level]} label={d.verdict.title} size={10.5} weight={600} />
        <Text style={[s.body, s.secondary, { marginTop: 1 }]}>{t(d.verdict.summary)}</Text>
      </View>
      {criteria ? <Text style={[s.body, { marginTop: 6 }]}>{criteria}</Text> : null}
      {d.notice ? (
        <Text style={[s.body, { marginTop: 6 }]}>
          <Text style={s.strong}>{S.notePrefix}</Text> {t(d.notice)}
        </Text>
      ) : null}
      {d.intro ? (
        <Sub title={S.introduction} long={isLong(d.intro)}>
          <Text style={s.body}>{t(d.intro)}</Text>
        </Sub>
      ) : null}
      {d.sections.length ? (
        <Table
          caption={S.resultsTable(table)}
          cols={[
            { title: S.colCharacteristic, width: 24 },
            { title: S.colResult, width: 34 },
            { title: S.colStatus, width: 15 },
            { title: S.colSource, width: 27 },
          ]}
          rows={d.sections.map((x) => [x.title, x.summary, sectionStatus(x), x.source])}
        />
      ) : null}
      {points.length ? (
        <Sub title={S.pointsToCheck} long={points.length > 6}>
          {points.map((p, i) => (
            <View key={i} style={{ flexDirection: 'row', marginTop: i ? 2 : 0 }} wrap={false}>
              <Text style={[s.body, { width: 16 }]}>{i + 1}.</Text>
              <Text style={[s.body, { flexGrow: 1, flexBasis: 0 }]}>{t(p)}</Text>
            </View>
          ))}
        </Sub>
      ) : null}
    </View>
  )
}

/* ---------- 2, 3, … one section per shown characteristic ---------- */

function Section({ d, x, n, table, figures }: { d: ReportDocData; x: ReportSectionData; n: number; table: number; figures: { kind: 'slope' | 'elevation' | 'distances'; n: number }[] }) {
  let sub = 1
  const rows = x.rows.length ? (
    <Table
      caption={S.sectionTable(table, x.title)}
      cols={[
        { title: S.colParameter, width: 55 },
        { title: S.colValue, width: 45, align: 'right' },
      ]}
      rows={x.rows.map(([k, v]) => [k, v])}
    />
  ) : null
  // A short results table stays on the page of its heading.
  const keepRows = x.rows.length <= 10
  return (
    <View>
      <View wrap={false}>
        <Text style={s.h1}>
          {n} {x.title}
        </Text>
        <StatusWord color={STATUS_SQUARE[x.status]} label={x.statusLabel} size={9.5} weight={500} />
        <Text style={s.h2}>
          {n}.{sub++} {S.result}
        </Text>
        <Text style={s.metric}>{t(x.metric)}</Text>
        {x.caption ? <Text style={[s.body, s.secondary]}>{t(x.caption)}</Text> : null}
        {keepRows ? rows : null}
      </View>
      {keepRows ? null : rows}
      {figures.map((f) =>
        f.kind === 'slope' && d.charts.slope ? (
          <SlopeFigure key={f.kind} c={d.charts.slope} n={f.n} />
        ) : f.kind === 'elevation' && d.charts.elevation ? (
          <ElevationFigure key={f.kind} c={d.charts.elevation} n={f.n} />
        ) : f.kind === 'distances' && d.charts.utilities ? (
          <DistancesFigure key={f.kind} c={d.charts.utilities} n={f.n} />
        ) : null,
      )}
      <Sub title={`${n}.${sub++} ${S.meaning}`}>
        <Text style={s.body}>{t(x.meaning)}</Text>
      </Sub>
      {x.criteria ? (
        <Sub title={`${n}.${sub++} ${S.criteria}`}>
          <Text style={[s.caption, { marginBottom: 1 }]}>{S.criteriaLabel}</Text>
          <Text style={s.body}>{t(x.criteria)}</Text>
        </Sub>
      ) : null}
      <Sub title={`${n}.${sub++} ${S.source}`}>
        <Text style={s.body}>
          {t(x.sourceLine)}
          {x.estimate ? ` ${S.estimate}` : ''}
        </Text>
      </Sub>
      {x.note ? (
        <Sub title={`${n}.${sub++} ${S.teamNote}`} long={isLong(x.note)}>
          <Text style={s.body}>{t(x.note)}</Text>
        </Sub>
      ) : null}
    </View>
  )
}

/* ---------- Document ---------- */

export function ReportDocument({ d }: { d: ReportDocData }) {
  const num = numbering(d)
  let n = 1
  return (
    <Document title={t(d.title)} author={S.docAuthor} subject={S.docSubject}>
      <Page size="A4" style={s.page}>
        <PageFooter />
        <Cover d={d} figure={num.cover} />
      </Page>

      <Page size="A4" style={s.page}>
        {/* Header and footer first, fixed, so they repeat on every page. */}
        <PageHeader title={d.title} />
        <PageFooter />
        <Summary d={d} table={num.results} />

        {d.sections.map((x) => {
          const p = num.perSection.get(x.id)!
          return <Section key={x.id} d={d} x={x} n={++n} table={p.table} figures={p.figures} />
        })}

        {d.intent ? (
          <View wrap={false}>
            <Text style={s.h1}>
              {++n} {S.intent}
            </Text>
            <Table
              caption={S.intentTable(num.intent)}
              cols={[
                { title: S.colParameter, width: 55 },
                { title: S.colValue, width: 45, align: 'right' },
              ]}
              rows={[
                [S.intentHouseType, d.intent.houseType],
                [S.intentFloors, d.intent.floors],
                [S.intentFootprint, d.intent.footprint],
              ]}
            />
          </View>
        ) : null}

        <View>
          <View wrap={isLong(d.notes)}>
            <Text style={s.h1} minPresenceAhead={40}>
              {++n} {S.notes}
            </Text>
            <Text style={s.body}>{d.notes ? t(d.notes) : S.noNotes}</Text>
          </View>
          {d.comments.length ? (
            <Table
              caption={S.commentsTable(num.comments)}
              cols={[
                { title: S.colAuthor, width: 20 },
                { title: S.colComment, width: 60 },
                { title: S.colWhen, width: 20, align: 'right' },
              ]}
              rows={d.comments.map((c) => [c.author, c.body, c.meta])}
            />
          ) : null}
        </View>

        <View break>
          <Text style={[s.h1, { marginTop: 0 }]}>{S.annexSources}</Text>
          <Text style={s.body}>{d.sources.length ? S.sourcesIntro : S.noSources}</Text>
          {d.sources.length ? (
            <Table
              caption={S.sourcesTable(num.sources)}
              cols={[
                { title: S.colSource, width: 27 },
                { title: S.colVintage, width: 12 },
                { title: S.colLicence, width: 31 },
                { title: S.colUrl, width: 30, mono: true },
              ]}
              rows={d.sources.map((r) => [r.source ?? '', r.vintage ?? '', r.licence ?? '', r.url ?? ''])}
            />
          ) : null}
        </View>

        <View>
          <Text style={s.h1} minPresenceAhead={60}>
            {S.annexGlossary}
          </Text>
          {GLOSSARY.map(([term, def]) => (
            <View key={term} style={[s.tr, { paddingVertical: 3 }]} wrap={false}>
              <Text style={[s.td, s.strong, { width: '24%' }]}>{term}</Text>
              <Text style={[s.td, { width: '76%' }]}>{def}</Text>
            </View>
          ))}
        </View>

        <View wrap={false}>
          <Text style={s.h1}>{S.annexDisclaimer}</Text>
          <Text style={s.body}>{S.disclaimer}</Text>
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
