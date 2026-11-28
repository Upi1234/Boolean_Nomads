import { bbox } from '@turf/turf'
import { plot } from './plot'

export interface PlotSummary {
  id: string
  name: string
  /** Verdict dot: buildable with conditions / buildable / not buildable. */
  status: string
  /** [w, s, e, n]; only plots with geometry can be flown to. */
  bounds?: [number, number, number, number]
}

export const PLOTS: PlotSummary[] = [
  { id: 'plot-08', name: 'Plot 08 · Vallvidrera', status: '#E3A008', bounds: bbox(plot) as PlotSummary['bounds'] },
  { id: 'plot-05', name: 'Plot 05 · Sant Cugat', status: '#2E9E5B' },
  { id: 'plot-02', name: 'Plot 02 · Terrassa (riverside)', status: '#D64545' },
]

export const plotById = (id: string) => PLOTS.find((p) => p.id === id)
