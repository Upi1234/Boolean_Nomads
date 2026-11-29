import { DISCLAIMER } from '../../data/reportData'

/* Every fixed string of the report PDF (English), so the document can be translated later.
   Card text (summary, metric, rows, meaning, criteria, source line) comes from the backend and is
   not here. Nothing here describes a plot: only labels, captions, the glossary and the disclaimer.
   Never "buildable", "feasible" or anything that suggests building is allowed (CLAUDE.md rule 4). */

export const S = {
  docSubject: 'Preliminary site assessment',
  docAuthor: 'Smart Valley',
  headerRight: 'Preliminary site assessment',
  page: (n: number, total: number) => `Page ${n} of ${total}`,

  /* Cover */
  coverEyebrow: 'PRELIMINARY SITE ASSESSMENT',
  keyLocation: 'Location',
  keyCentre: 'Centre of the drawn outline (WGS84)',
  keyCentreNote: 'computed from the outline drawn on the map',
  keyArea: 'Area',
  keyPerimeter: 'Perimeter of the drawn outline',
  keyElevation: 'Elevation range of the sample points',
  keyBuildingType: 'Building type',
  keyDate: 'Report date',
  keyId: 'Report ID',
  snapshotMissing: 'Map snapshot not available',
  snapshotCaption: (n: number) =>
    `Figure ${n}. The drawn outline on the map when the report was generated. Imagery © Esri, Maxar, Earthstar Geographics, or © OpenStreetMap contributors.`,

  /* 1 Summary */
  summary: 'Summary',
  criteriaDealbreakers: (names: string[]) => `Deal-breakers chosen by the team: ${names.join(', ')}.`,
  criteriaNoDealbreakers: 'The team chose no deal-breakers.',
  criteriaChanged: 'Some thresholds were changed by the team (marked in each section).',
  criteriaOwn: 'The thresholds and deal-breakers are the team’s own criteria, not planning or legal rules.',
  notePrefix: 'Note:',
  introduction: 'Introduction',
  resultsTable: (n: number) => `Table ${n}. Results by characteristic.`,
  colCharacteristic: 'Characteristic',
  colResult: 'Result',
  colStatus: 'Status',
  colSource: 'Source',
  pointsToCheck: 'Points to check',
  dealbreakerMark: '(deal-breaker)',

  /* One section per characteristic */
  result: 'Result',
  sectionTable: (n: number, title: string) => `Table ${n}. ${title}: results.`,
  colParameter: 'Parameter',
  colValue: 'Value',
  meaning: 'What it means',
  criteria: 'Criteria',
  criteriaLabel: 'Team criteria, not a planning or legal rule',
  source: 'Source',
  estimate: '(estimate, check on site)',
  teamNote: 'Team note',

  /* Figures (captions below the figure, with the chart's own source) */
  slopeAxis: 'Share of sample points (%)',
  slopeCaption: (n: number) => `Figure ${n}. Slope classes: share of the sample points in each class.`,
  elevationAxisY: 'Height (m)',
  elevationAxisX: 'Distance along the line from the lowest to the highest point (m)',
  elevationCaption: (n: number) => `Figure ${n}. Elevation of the sample points. Each dot is a sample point, placed by its distance along that line.`,
  heightDifference: (diff: string, min: number, max: number) => `Height difference: ${diff} m (${min}–${max} m)`,
  distancesAxis: 'Straight-line distance (square-root scale)',
  distancesCaption: (n: number) => `Figure ${n}. Distances. Straight-line distances; bar length on a square-root scale.`,
  figureSource: (source: string) => `Source: ${source}`,

  /* After the sections */
  intent: 'Building intent',
  intentTable: (n: number) => `Table ${n}. Building intent chosen by the team.`,
  intentHouseType: 'House type',
  intentFloors: 'Floors',
  intentFootprint: 'Approximate footprint',
  notes: 'Notes',
  noNotes: 'No team notes for this report.',
  comments: 'Open comments on the plot',
  commentsTable: (n: number) => `Table ${n}. Open comments on the plot.`,
  colAuthor: 'Author',
  colComment: 'Comment',
  colWhen: 'When',

  /* Annexes */
  annexSources: 'Annex A. Sources',
  sourcesTable: (n: number) => `Table ${n}. Sources of the figures in this report.`,
  sourcesIntro: 'One row per source behind the figures of the characteristics shown. Values entered by the team cite their author and the date they were entered. Empty cells: the source gave no value.',
  noSources: 'No figure in this report has a source with data.',
  colVintage: 'Vintage',
  colLicence: 'Licence',
  colUrl: 'URL',
  annexGlossary: 'Annex B. Glossary',
  annexDisclaimer: 'Annex C. Disclaimer',
  disclaimer: `${DISCLAIMER} It does not replace official planning information.`,
}

/** Annex B. Agrees with docs/REPORT_SPEC.md; never suggests that building is allowed. */
export const GLOSSARY: [string, string][] = [
  ['Good', 'The measured value is within the good threshold the team set for this characteristic.'],
  ['Look at', 'The value is past the team’s good threshold but not past its red-flag threshold; or a mapped feature (flooded ground, a protected site) is within the distance the team set; or the team answered “nearby” or “unpaved track”. A point to check before deciding.'],
  ['Red flag', 'The value is past the team’s red-flag threshold; or a sample point lies inside a mapped flood zone or protected site; or the team answered that there is no connection or no road.'],
  ['No data', 'No usable value came from the data sources and the team has not entered one. Never counted as a pass: an open item to fill in.'],
  ['Not judged', 'Shown for information only, with no status (land cover: what covers the land today is neither a pass nor a fail).'],
  ['Deal-breaker', 'A characteristic the team chose as decisive: a red flag on it gives “Deal-breaker failed”, and no data on it gives “Not enough data”. The team’s own choice, not a planning or legal rule.'],
  ['Sample point', 'A point of a regular grid inside the drawn outline (at most 24) where the values are read.'],
  ['Drawn outline', 'The shape drawn on the map to mark the plot. It is approximate and is not the surveyed plot, so its area is never called the plot area.'],
  ['Team value', 'A value entered by a member of the project team, with their name and the date, that fills a gap in the data or replaces a value the team knows better. The replaced value is kept.'],
]
