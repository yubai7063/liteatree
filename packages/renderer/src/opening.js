// Opening timeline, the same for every theme (scene.js drives it, tree.js draws it). Seconds from the moment the
// world starts, on a black screen:
//   points   the topper's outline points light up one by one
//   trace    a line runs from point to point around the outline
//   body     the solid topper brightens (and the sketch fades into it)
//   gather   stardust, baubles and gifts fly in from all sides into the 星光漂浮 ball (at its
//            largest, BALL_SIZE) while the topper drops, all there as it reaches the foot
//   drop     the topper falls to the foot of the tree, shrinking from its close-up to CLIMB_SIZE
//   climb    it flies up the garland's spiral to the tip; the garland (when there is one) lights up behind it
//   settle   the tree builds itself LAG seconds behind the topper: every piece is home that long after the topper
//            flew past it
//   finish   the LAG seconds after the topper has landed: it takes its configured size
//   reveal   what 星光漂浮 hides (needles, trunk) fades in with the sky, ground (or galaxy disc), snow and photos
// Lite runs the same steps faster. Tune here: every phase is [start, end].
const LAG = 0.5
const CLIMB = 5.5
const FOOT = 7.6 // the topper reaches the foot of the tree
const LANDED = FOOT + CLIMB
const PHASES = {
  points: [0.6, 2.0],
  trace: [1.7, 3.7],
  body: [3.4, 4.7],
  sketch: [4.0, 5.0], // the sketch fading out
  gather: [4.6, FOOT],
  drop: [4.6, FOOT],
  climb: [FOOT, LANDED],
  finish: [LANDED, LANDED + LAG],
  reveal: [LANDED + 0.1, LANDED + 2.1],
}
export const OPENING_LENGTH = LANDED + 2.3
const LITE_PACE = 0.65
// The topper starts at this size so it reads in the middle of the black screen, and climbs at CLIMB_SIZE,
// both whatever its configured size.
export const CLOSE_UP = 2.3
export const CLIMB_SIZE = 0.8
// tree.burstSize of the opening's ball, whatever the configured one.
export const BALL_SIZE = 1
// The ball keeps turning the way the topper flies, by this many radians until the last piece is home.
const BALL_TURN = 2.4
// How long a piece takes to get home, as a share of the climb. settle runs from -TRAVEL to 1.
export const TRAVEL = 0.24

const smooth = x => x * x * (3 - 2 * x)
const clamp = x => Math.min(1, Math.max(0, x))
const linear = (t, [start, end]) => (t - start) / (end - start)
const phase = (t, range) => smooth(clamp(linear(t, range)))
// Steady speed with a short run-up and slow-down (each EDGE of the way in time).
const EDGE = 0.15
function cruise(x) {
  if (x <= 0) return 0
  if (x >= 1) return 1
  const v = 1 / (1 - EDGE)
  if (x < EDGE) return v * x * x / (2 * EDGE)
  if (x > 1 - EDGE) return 1 - v * (1 - x) * (1 - x) / (2 * EDGE)
  return v * (x - EDGE / 2)
}

export function openingLength(lite) {
  return OPENING_LENGTH * (lite ? LITE_PACE : 1)
}

/** Opening state at t seconds. done: past the end, every value at its final place. */
export function openingAt(t, lite = false) {
  const s = lite ? t / LITE_PACE : t
  const p = PHASES
  const behind = linear(s - LAG, p.climb)
  return {
    points: phase(s, p.points),
    // The trace is linear so the line runs at a steady pace.
    trace: clamp(linear(s, p.trace)),
    body: phase(s, p.body),
    sketch: 1 - phase(s, p.sketch),
    // Linear: each piece eases in on its own.
    gather: clamp(linear(s, p.gather)),
    // Still to turn; 0 for good once everything is home.
    turn: BALL_TURN * (clamp(linear(s, [p.gather[0], p.finish[1]])) - 1),
    drop: phase(s, p.drop),
    climb: cruise(linear(s, p.climb)),
    // Below 0 the first pieces are already on their way to the foot of the tree.
    settle: behind < 0 ? Math.max(-TRAVEL, behind) : cruise(behind),
    finish: phase(s, p.finish),
    reveal: phase(s, p.reveal),
    done: s >= OPENING_LENGTH,
  }
}
