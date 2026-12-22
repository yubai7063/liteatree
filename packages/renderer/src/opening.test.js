import { describe, expect, it } from 'vitest'
import { OPENING_PLANS, TRAVEL, openingAt, openingLength } from './opening'

describe.each(OPENING_PLANS)('openingAt, plan %s', plan => {
  const length = openingLength(false, plan)
  const at = t => openingAt(t, false, plan)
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
    for (const value of [0.1, 0.5, 0.9]) expect(reach('settle', value) - reach('climb', value)).toBeCloseTo(0.5, 1)
    expect(reach('finish', 1) - reach('climb', 1)).toBeCloseTo(0.5, 1)
  })

  it('never leaves the finished ball hanging: the tree starts to build by the time the topper is down', () => {
    expect(reach('gather', 1)).toBeLessThanOrEqual(reach('drop', 1) + 0.02)
    expect(reach('settle', -TRAVEL + 0.001)).toBeLessThan(reach('drop', 1))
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
    const lite = openingLength(true, plan)
    expect(lite).toBeLessThan(length)
    expect(openingAt(lite + 0.01, true, plan).done).toBe(true)
    expect(openingAt(lite, false, plan).done).toBe(false)
  })
})
