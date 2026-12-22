import { describe, expect, it } from 'vitest'
import { TRAVEL, climbAt, climbTime, homeAt, openingAt, openingLength } from './opening'

describe('openingAt', () => {
  const length = openingLength(false)
  const at = t => openingAt(t)
  const reach = (key, value) => { for (let t = 0; t <= length; t += 0.01) if (at(t)[key] >= value) return t; return Infinity }

  it('starts on a black screen', () => {
    expect(at(0)).toMatchObject({ points: 0, trace: 0, body: 0, drop: 0, climb: 0, settle: -TRAVEL, finish: 0, reveal: 0, done: false })
  })

  it('ends with everything in place', () => {
    expect(at(length)).toMatchObject({ points: 1, trace: 1, body: 1, sketch: 0, gather: 1, drop: 1, climb: 1, settle: 1, finish: 1, reveal: 1, done: true })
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

  it('climbs ever faster until it brakes for the tip', () => {
    const rate = x => climbAt(x + 0.01) - climbAt(x)
    for (let x = 0; x < 0.87; x += 0.02) expect(rate(x + 0.02)).toBeGreaterThan(rate(x))
    for (let y = 0; y <= 1; y += 0.05) expect(climbAt(climbTime(y))).toBeCloseTo(y, 6)
  })

  it('stays in range and never runs backwards', () => {
    let previous = at(0)
    for (let t = 0.05; t <= length + 1; t += 0.05) {
      const o = at(t)
      for (const key of ['points', 'trace', 'body', 'gather', 'drop', 'climb', 'settle', 'finish', 'reveal']) {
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
