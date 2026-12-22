// Opening timeline, the same for every theme (scene.js drives it, tree.js draws it). Seconds from the moment the
// world starts, on a black screen:
//   points   the topper's outline points light up one by one
//   trace    a line runs from point to point around the outline
//   body     the solid topper brightens (and the sketch fades into it)
//   gather   stardust, baubles and gifts fly in from all sides into the 星光漂浮 ball around the topper
//   grow     the garland builds from the bottom of the tree up
//   settle   a little behind it, the floating stardust collapses into the tree, bottom first
//   reveal   what 星光漂浮 hides (needles, trunk) fades in with the sky, ground (or galaxy disc), snow and photos
// Lite runs the same steps faster. Tune here: every phase is [start, end].
const PHASES = {
  points: [0.6, 2.0],
  trace: [1.7, 3.7],
  body: [3.4, 4.7],
  sketch: [4.0, 5.0], // the sketch fading out
  shrink: [4.6, 7.2], // the topper easing from its close-up size to its real size
  gather: [4.6, 7.6],
  grow: [7.3, 11.3],
  settle: [8.1, 12.1],
  reveal: [11.2, 13.2],
}
export const OPENING_LENGTH = 13.4
const LITE_PACE = 0.65
// The topper starts this much larger so it reads in the middle of the black screen.
const CLOSE_UP = 2.3

const smooth = x => x * x * (3 - 2 * x)
function phase(t, [start, end]) {
  return t <= start ? 0 : t >= end ? 1 : smooth((t - start) / (end - start))
}

export function openingLength(lite) {
  return OPENING_LENGTH * (lite ? LITE_PACE : 1)
}

/** Opening state at t seconds. done: past the end, every value at its final place. */
export function openingAt(t, lite = false) {
  const s = lite ? t / LITE_PACE : t
  const shrink = phase(s, PHASES.shrink)
  return {
    points: phase(s, PHASES.points),
    // The trace is linear so the line runs at a steady pace.
    trace: Math.min(1, Math.max(0, (s - PHASES.trace[0]) / (PHASES.trace[1] - PHASES.trace[0]))),
    body: phase(s, PHASES.body),
    sketch: 1 - phase(s, PHASES.sketch),
    topperScale: CLOSE_UP + (1 - CLOSE_UP) * shrink,
    gather: phase(s, PHASES.gather),
    grow: Math.min(1, Math.max(0, (s - PHASES.grow[0]) / (PHASES.grow[1] - PHASES.grow[0]))),
    settle: phase(s, PHASES.settle),
    reveal: phase(s, PHASES.reveal),
    done: s >= OPENING_LENGTH,
  }
}
