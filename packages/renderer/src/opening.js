// Opening timeline, the same for every theme (scene.js drives it, tree.js draws it). Seconds from the moment the
// world starts, on a black screen:
//   points   the topper's outline points light up one by one
//   trace    a line runs from point to point around the outline
//   body     the solid topper brightens (and the sketch fades into it)
//   gather   stardust, baubles and gifts fly in from all sides into the 星光漂浮 ball (at its
//            largest, BALL_SIZE) while the topper drops. The last ones arrive as the first pieces of the tree are home
//   drop     the topper falls to the foot of the tree, shrinking from its close-up to CLIMB_SIZE, and swings into
//            the spiral without stopping
//   climb    it flies up the garland's spiral to the tip, ever faster (climbAt); the garland (when there is one) lights up behind it
//   settle   the tree builds itself LAG seconds behind the topper: every piece is home that long after the topper
//            flew past it
//   finish   the LAG seconds after the topper has landed: it takes its configured size
//   reveal   what 星光漂浮 hides (needles, trunk) fades in with the sky, ground (or galaxy disc) and snow
//   photos   the stardust that stayed afloat (strays.js) gathers into the frame shapes while the tree is still
//            building (formEntry), then the clusters turn into the photos together with the topper's burst (photoEntry)
// Lite runs the same steps faster. Tune here: every phase is [start, end].
const LAG = 0.5
const CLIMB = 7
const FOOT = 7.6 // the topper reaches the foot of the tree
const LANDED = FOOT + CLIMB
// When the tree is whole, the topper sets off a particle burst (scene.js); the background (sky, terrain, ground,
// snow) reveals quickly with it (world), while the needles and gifts keep fading over the slower reveal.
export const BURST_AT = LANDED + 0.3
// The photos' stardust gathers into the frames over FORM (seconds from, to); the photos appear over APPEAR.
const FORM = [LANDED - 4.1, LANDED + 0.4]
const APPEAR = [BURST_AT, BURST_AT + 1.2]
const PHASES = {
  points: [0.6, 2.0],
  trace: [1.7, 3.7],
  body: [3.4, 4.7],
  sketch: [4.0, 5.0], // the sketch fading out
  gather: [4.6, FOOT + LAG],
  drop: [4.6, FOOT],
  climb: [FOOT, LANDED],
  finish: [LANDED, LANDED + LAG],
  reveal: [LANDED + 0.1, LANDED + 2.1],
  world: [BURST_AT, BURST_AT + 0.8],
  photos: [FORM[0], APPEAR[1]],
}
export const OPENING_LENGTH = LANDED + 2.3
const LITE_PACE = 0.65
/** When the burst starts, in real seconds (lite runs the opening faster). */
export const burstStart = lite => BURST_AT * (lite ? LITE_PACE : 1)
// The topper starts at this size so it reads in the middle of the black screen, and climbs at CLIMB_SIZE,
// both whatever its configured size (CLIMB_SIZE grows with the camera distance on portrait phones: topperZoom, scene.js).
export const CLOSE_UP = 2.3
export const CLIMB_SIZE = 0.8
// tree.burstSize of the opening's ball, whatever the configured one.
export const BALL_SIZE = 1
// The ball keeps turning the way the topper flies, by this many radians until the last piece is home.
const BALL_TURN = 2.4
// How long a piece takes to get home, as a share of the climb's time. settle is a clock from -TRAVEL to 1.
export const TRAVEL = 0.19
// Pieces the topper passes later set off earlier and take up to this much longer, so the ball starts turning into
// the tree as soon as it is complete instead of hanging there until the topper comes by.
const TRAVEL_MORE = 0.4
/** 0 = in the ball, 1 = home, for a piece the topper passes at climb time pass. Eased by the caller. */
export const homeAt = (settle, pass) => clamp((settle - pass) / (TRAVEL + TRAVEL_MORE * pass) + 1)

const smooth = x => x * x * (3 - 2 * x)
const clamp = x => Math.min(1, Math.max(0, x))
const linear = (t, [start, end]) => (t - start) / (end - start)
const phase = (t, range) => smooth(clamp(linear(t, range)))
// The drop ends at DROP_END times its average speed, about 4.1 units/s.
const DROP_END = 1.5
const fall = x => x * x * (3 - DROP_END + (DROP_END - 2) * x)
// The climb starts at rate CLIMB_START (about 4.5 units/s, just above the end of the drop), speeds up steadily to
// CLIMB_TOP and brakes over the last BRAKE of its time. Rates are climb per climb time, so they average 1.
const CLIMB_START = 0.141
const BRAKE = 0.1
const CLIMB_TOP = 2 - CLIMB_START * (1 - BRAKE)
const GAIN = (CLIMB_TOP - CLIMB_START) / (2 * (1 - BRAKE))
const BRAKE_AT = 1 - CLIMB_TOP * BRAKE / 2
/** How far up the spiral (0..1) the topper is after a share x of the climb's time. */
export function climbAt(x) {
  if (x <= 0) return 0
  if (x >= 1) return 1
  return x < 1 - BRAKE ? x * (CLIMB_START + GAIN * x) : 1 - CLIMB_TOP * (1 - x) * (1 - x) / (2 * BRAKE)
}
/** The inverse of climbAt. */
export function climbTime(y) {
  if (y <= 0) return 0
  if (y >= 1) return 1
  return y < BRAKE_AT
    ? (Math.sqrt(CLIMB_START * CLIMB_START + 4 * GAIN * y) - CLIMB_START) / (2 * GAIN)
    : 1 - Math.sqrt(2 * BRAKE * (1 - y) / CLIMB_TOP)
}
// climbTime and homeAt for the stardust shader.
const f = x => x.toFixed(6)
export const openingGLSL = `
  float climbTime(float y){
    y=clamp(y,0.,1.);
    return y<${f(BRAKE_AT)}
      ? (sqrt(${f(CLIMB_START * CLIMB_START)}+${f(4 * GAIN)}*y)-${f(CLIMB_START)})/${f(2 * GAIN)}
      : 1.-sqrt(${f(2 * BRAKE / CLIMB_TOP)}*(1.-y));
  }
  float homeAt(float settle,float pass){
    return clamp((settle-pass)/(${f(TRAVEL)}+${f(TRAVEL_MORE)}*pass)+1.,0.,1.);
  }
`

/** Seconds from the first photo setting off to the last one hanging, however many there are. */
export function photosLength(lite) {
  return (PHASES.photos[1] - PHASES.photos[0]) * (lite ? LITE_PACE : 1)
}
// The photos' one progress x (0..1) runs two staged passes. First, while the tree is still building, the stardust
// gathers into each frame's shape (formEntry, over x up to GATHERED). Then, as the topper's burst goes off, the
// frame-shaped clusters fade into the pictures (photoEntry, from REVEALS on). Each pass staggers the photos low to
// high by its own share; the rest spreads the starts. Frames gather in overlapping batches; photos appear almost
// at once, with the burst and the background.
const GATHERED = linear(FORM[1], PHASES.photos), REVEALS = linear(APPEAR[0], PHASES.photos)
const GATHER_SHARE = 0.68, PHOTO_SHARE = 0.8
const stagger = (x, rank, count, share) => {
  const start = count > 1 ? rank / (count - 1) * (1 - share) : 0
  return clamp((x - start) / share)
}
/** How far (0..1) frame rank of count has gathered into its shape when photos stands at x. */
export function formEntry(x, rank, count) {
  return stagger(clamp(x / GATHERED), rank, count, GATHER_SHARE)
}
/** How far (0..1) the photo at place rank of count has faded in when photos stands at x. */
export function photoEntry(x, rank, count) {
  return stagger(x <= REVEALS ? 0 : (x - REVEALS) / (1 - REVEALS), rank, count, PHOTO_SHARE)
}

export function openingLength(lite) {
  return OPENING_LENGTH * (lite ? LITE_PACE : 1)
}

/** Opening state at t seconds. done: past the end, every value but photos at its final place. */
export function openingAt(t, lite = false) {
  const s = lite ? t / LITE_PACE : t
  const p = PHASES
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
    drop: fall(clamp(linear(s, p.drop))),
    climb: climbAt(linear(s, p.climb)),
    // Climb time, not height, so every piece takes equally long to get home. Below 0 the first ones are on their way.
    settle: Math.min(1, Math.max(-TRAVEL, linear(s - LAG, p.climb))),
    finish: phase(s, p.finish),
    reveal: phase(s, p.reveal),
    world: phase(s, p.world),
    photos: clamp(linear(s, p.photos)),
    done: s >= OPENING_LENGTH,
  }
}
