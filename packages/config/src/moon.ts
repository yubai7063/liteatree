// The moon shows the real lunar phase of the visitor's day (Beijing time). The phase angle uses the low-precision
// series in Meeus, Astronomical Algorithms ch. 48, good to well under a degree, far finer than the moon's few pixels.

const rad = Math.PI / 180

export interface MoonPhase {
  /** Lit fraction of the disc, 0 (new) … 1 (full). */
  illumination: number
  /** Position in the synodic month: 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter. */
  phase: number
  /** True from new to full: lit on the right, as seen from the northern hemisphere. */
  waxing: boolean
}

/** Phase at an exact instant. */
export function moonPhaseAt(date: Date): MoonPhase {
  const T = (date.getTime() / 86400000 + 2440587.5 - 2451545) / 36525
  const D = 297.8501921 + 445267.1114034 * T - 0.0018819 * T * T
  const M = 357.5291092 + 35999.0502909 * T
  const Mp = 134.9633964 + 477198.8675055 * T + 0.0087414 * T * T
  const s = (deg: number) => Math.sin(deg * rad)
  const i = 180 - D - 6.289 * s(Mp) + 2.1 * s(M) - 1.274 * s(2 * D - Mp) - 0.658 * s(2 * D) - 0.214 * s(2 * Mp) - 0.11 * s(D)
  const angle = Math.acos(Math.cos(i * rad)) / rad // 0 full … 180 new
  const waxing = ((D % 360) + 360) % 360 < 180
  return {
    illumination: (1 + Math.cos(angle * rad)) / 2,
    phase: waxing ? (180 - angle) / 360 : (180 + angle) / 360,
    waxing,
  }
}

/** The season the platform runs (CLAUDE.md): dates outside it use the nearest end. */
export const MOON_SEASON = { from: '2026-12-01', to: '2027-02-28' } as const

/** Phase for the visitor's day in Beijing (UTC+8), taken at 20:00 Beijing time, when the page is most likely viewed. */
export function moonPhase(now: Date = new Date()): MoonPhase {
  const beijing = new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 10)
  const day = beijing < MOON_SEASON.from ? MOON_SEASON.from : beijing > MOON_SEASON.to ? MOON_SEASON.to : beijing
  return moonPhaseAt(new Date(day + 'T20:00:00+08:00'))
}
