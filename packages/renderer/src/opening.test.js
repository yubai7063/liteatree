import { describe, expect, it } from 'vitest'
import { OPENING_LENGTH, openingAt, openingLength } from './opening'

describe('openingAt', () => {
  it('starts on a black screen', () => {
    const o = openingAt(0)
    expect(o).toMatchObject({ points: 0, trace: 0, body: 0, gather: 0, grow: 0, settle: 0, reveal: 0, done: false })
    expect(o.topperScale).toBeGreaterThan(1)
  })

  it('ends with everything in place', () => {
    const o = openingAt(OPENING_LENGTH)
    expect(o).toMatchObject({ points: 1, trace: 1, body: 1, sketch: 0, topperScale: 1, gather: 1, grow: 1, settle: 1, reveal: 1, done: true })
  })

  it('runs the steps in order: points, trace, body, gather, garland, stardust, reveal', () => {
    const first = key => {
      for (let t = 0; t <= OPENING_LENGTH; t += 0.05) if (openingAt(t)[key] > 0) return t
      return Infinity
    }
    const order = ['points', 'trace', 'body', 'gather', 'grow', 'settle', 'reveal'].map(first)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
  })

  it('keeps every value in 0..1 and never runs backwards', () => {
    let previous = openingAt(0)
    for (let t = 0.1; t <= OPENING_LENGTH + 1; t += 0.1) {
      const o = openingAt(t)
      for (const key of ['points', 'trace', 'body', 'gather', 'grow', 'settle', 'reveal']) {
        expect(o[key]).toBeGreaterThanOrEqual(previous[key])
        expect(o[key]).toBeLessThanOrEqual(1)
      }
      previous = o
    }
  })

  it('runs faster in lite mode', () => {
    expect(openingLength(true)).toBeLessThan(openingLength(false))
    expect(openingAt(openingLength(true), true).done).toBe(true)
    expect(openingAt(openingLength(true), false).done).toBe(false)
  })
})
