import type { Project } from '../store'

/** Where the project's plot is: last searched place, else the plot's centre, else "No plot yet". */
export function projectLocation(p: Project) {
  if (p.location) return p.location
  const ring = p.plot?.geometry.coordinates[0]
  if (!ring) return 'No plot yet'
  const lng = ring.reduce((a, c) => a + c[0], 0) / ring.length
  const lat = ring.reduce((a, c) => a + c[1], 0) / ring.length
  return `${lat.toFixed(4)}° N, ${lng.toFixed(4)}° ${lng >= 0 ? 'E' : 'W'}`
}
