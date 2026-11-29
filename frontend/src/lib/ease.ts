/** Shared easing for the analysis flow's map animations. */
export const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2

/** The results layers fade in over this while the "generating report" glow fades out. */
export const RESULTS_FADE_MS = 1000
