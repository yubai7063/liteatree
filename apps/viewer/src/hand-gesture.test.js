import { describe, expect, it } from 'vitest'
import { createHandTracker } from './hand-gesture'

function makeHand(pose, shiftX = 0) {
  const pts = Array.from({ length: 21 }, () => ({ x: 0.5 + shiftX, y: 0.5, z: 0 }))
  // Wrist and palm knuckles
  pts[0] = { x: 0.5 + shiftX, y: 0.7, z: 0 }
  pts[5] = { x: 0.42 + shiftX, y: 0.52, z: 0 }
  pts[9] = { x: 0.5 + shiftX, y: 0.5, z: 0 }
  pts[13] = { x: 0.56 + shiftX, y: 0.52, z: 0 }
  pts[17] = { x: 0.62 + shiftX, y: 0.55, z: 0 }

  if (pose === 'fist') {
    // Thumb tucked close to palm (9), closer than joint 3
    pts[3] = { x: 0.44 + shiftX, y: 0.58, z: 0 }
    pts[4] = { x: 0.48 + shiftX, y: 0.53, z: 0 }
    // Four fingers curled inward
    for (const [base, joint, tip] of [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]]) {
      const b = pts[base]
      pts[joint] = { x: b.x, y: b.y - 0.05, z: 0 }
      pts[tip] = { x: b.x, y: b.y + 0.02, z: 0 }
    }
  } else {
    // Open hand: thumb away, all four fingers extended upward
    pts[3] = { x: 0.36 + shiftX, y: 0.58, z: 0 }
    pts[4] = { x: 0.3 + shiftX, y: 0.54, z: 0 }
    for (const [base, joint, tip] of [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]]) {
      const b = pts[base]
      pts[joint] = { x: b.x, y: b.y - 0.09, z: 0 }
      pts[tip] = { x: b.x, y: b.y - 0.18, z: 0 }
    }
  }
  return pts
}

describe('createHandTracker fist rotation anchor', () => {
  it('switches to palm anchor (landmark 9) during fist and smooths movement', () => {
    const track = createHandTracker()
    const fist0 = makeHand('fist', 0)
    // Confirm fist (3+ frames and >= 120ms)
    track(fist0, 1, 0)
    track(fist0, 1, 60)
    const entered = track(fist0, 1, 130)
    expect(entered.gesture).toBe('fist')
    // Snaps directly to mirrored landmark 9 (1 - 0.5 = 0.5)
    expect(entered.x).toBeCloseTo(1 - fist0[9].x, 5)

    // Move fist horizontally: smoothed from previous palm x instead of jumping
    const fistMoved = makeHand('fist', 0.1)
    const moved = track(fistMoved, 1, 200)
    expect(moved.gesture).toBe('fist')
    const targetX = 1 - fistMoved[9].x
    expect(moved.x).toBeCloseTo(entered.x + (targetX - entered.x) * 0.38, 5)

    // Switching back to open snaps to index tip (landmark 8)
    const open = makeHand('open', 0.1)
    track(open, 1, 260)
    const opened = track(open, 1, 340)
    expect(opened.gesture).toBe('open')
    expect(opened.x).toBeCloseTo(1 - open[8].x, 5)
  })
})
