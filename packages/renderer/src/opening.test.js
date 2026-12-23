import { describe, expect, it } from 'vitest'
import { photoOpacity, strayShare } from './strays'
import { BURST_AT, TRAVEL, burstStart, climbAt, climbTime, formEntry, homeAt, openingAt, openingLength, photoEntry } from './opening'

describe('openingAt', () => {
  const length = openingLength(false)
  const at = t => openingAt(t)
  const reach = (key, value) => { for (let t = 0; t <= length; t += 0.01) if (at(t)[key] >= value) return t; return Infinity }

  it('starts on a black screen', () => {
    expect(at(0)).toMatchObject({ points: 0, trace: 0, body: 0, drop: 0, climb: 0, settle: -TRAVEL, finish: 0, reveal: 0, world: 0, done: false })
  })

  it('ends with everything in place', () => {
    expect(at(length)).toMatchObject({ points: 1, trace: 1, body: 1, sketch: 0, gather: 1, drop: 1, climb: 1, settle: 1, finish: 1, reveal: 1, world: 1, done: true })
  })

  it('runs the steps in order: points, trace, body, drop, climb, finish', () => {
    const order = ['points', 'trace', 'body', 'drop', 'climb', 'finish'].map(key => reach(key, 0.001))
    expect([...order].sort((a, b) => a - b)).toEqual(order)
  })

  it('builds the tree half a second behind the topper, which then takes its final size', () => {
    for (const x of [0.1, 0.5, 0.9]) expect(reach('settle', x) - reach('climb', climbAt(x))).toBeCloseTo(0.5, 1)
    expect(reach('finish', 1) - reach('climb', 1)).toBeCloseTo(0.5, 1)
  })

  it('never leaves the finished ball hanging: the first pieces are home as the last ones arrive', () => {
    expect(reach('gather', 1)).toBeCloseTo(reach('settle', 0), 1)
    expect(reach('gather', 1) - reach('drop', 1)).toBeCloseTo(0.5, 1)
  })

  it('has a good part of the ball under way when it is complete, each piece home as its turn comes', () => {
    const { settle } = at(reach('gather', 1))
    for (const pass of [0, 0.15, 0.3]) expect(homeAt(settle, pass)).toBeGreaterThan(0)
    for (const pass of [0, 0.5, 1]) {
      expect(homeAt(-TRAVEL, pass)).toBeCloseTo(0)
      expect(homeAt(pass, pass)).toBe(1)
    }
  })

  it('shapes the frames during the build, then brings the photos in with the topper burst', () => {
    const { photos: burst } = at(BURST_AT)
    for (const count of [1, 2, 12, 100]) {
      for (let rank = 0; rank < count; rank++) {
        expect(formEntry(0, rank, count)).toBe(0)
        // All but settled when the burst goes off; no photo shows before it, every photo is there soon after.
        expect(formEntry(burst, rank, count)).toBeGreaterThan(0.95)
        expect(photoEntry(burst, rank, count)).toBeCloseTo(0)
        expect(photoOpacity(photoEntry(at(BURST_AT + 0.6).photos, rank, count))).toBeGreaterThan(0)
        expect(photoOpacity(photoEntry(at(BURST_AT + 1.1).photos, rank, count))).toBe(1)
        expect(photoEntry(1, rank, count)).toBe(1)
        // Both passes stagger the photos low to high.
        if (rank) {
          for (let x = 0; x <= 1; x += 0.05) {
            expect(formEntry(x, rank, count)).toBeLessThanOrEqual(formEntry(x, rank - 1, count))
            expect(photoEntry(x, rank, count)).toBeLessThanOrEqual(photoEntry(x, rank - 1, count))
          }
        }
      }
    }
    expect(at(length - 0.01).photos).toBe(1)
  })

  it('gives every photo its own stardust, within a limit for the device', () => {
    expect(strayShare(16, 'full').each).toBe(strayShare(8, 'full').each)
    for (const [kind, limit] of [['full', 14800], ['touch', 6000], ['lite', 1600]]) {
      for (const count of [1, 8, 100]) expect(strayShare(count, kind).each * count).toBeLessThanOrEqual(limit)
    }
    expect(photoOpacity(0)).toBe(0)
    expect(photoOpacity(1)).toBe(1)
  })

  it('climbs ever faster until it brakes for the tip', () => {
    const rate = x => climbAt(x + 0.01) - climbAt(x)
    for (let x = 0; x < 0.87; x += 0.02) expect(rate(x + 0.02)).toBeGreaterThan(rate(x))
    for (let y = 0; y <= 1; y += 0.05) expect(climbAt(climbTime(y))).toBeCloseTo(y, 6)
  })

  it('reveals the background quickly with the topper burst', () => {
    expect(at(BURST_AT - 0.01).world).toBe(0)
    expect(at(BURST_AT + 0.4).world).toBeGreaterThan(0.4)
    expect(at(BURST_AT + 0.85).world).toBe(1)
    expect(burstStart(true)).toBeLessThan(burstStart(false))
  })

  it('stays in range and never runs backwards', () => {
    let previous = at(0)
    for (let t = 0.05; t <= length + 1; t += 0.05) {
      const o = at(t)
      for (const key of ['points', 'trace', 'body', 'gather', 'drop', 'climb', 'settle', 'finish', 'reveal', 'world']) {
        expect(o[key]).toBeGreaterThanOrEqual(previous[key])
        expect(o[key]).toBeLessThanOrEqual(1)
      }
      previous = o
    }
  })

  it('runs faster in lite mode', () => {
    const lite = openingLength(true)
    expect(lite).toBeLessThan(length)
    expect(openingAt(lite + 0.01, true).done).toBe(true)
    expect(openingAt(lite).done).toBe(false)
  })
})
