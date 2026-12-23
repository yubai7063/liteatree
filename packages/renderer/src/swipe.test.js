import { describe, expect, it } from 'vitest'
import { swipeAxis, swipeStep, wrapIndex } from './swipe'

describe('swipe', () => {
  it('goes to the next photo on a left swipe and back on a right one', () => {
    expect(swipeStep(-80, 10)).toBe(1)
    expect(swipeStep(80, -10)).toBe(-1)
  })
  it('goes round at both ends', () => {
    expect(wrapIndex(0, -1, 4)).toBe(3)
    expect(wrapIndex(3, 1, 4)).toBe(0)
    expect(wrapIndex(1, 1, 4)).toBe(2)
    expect(wrapIndex(0, 1, 1)).toBe(0)
  })
  it('ignores short and mostly vertical moves', () => {
    expect(swipeStep(-50, 0)).toBe(0)
    expect(swipeStep(-80, 120)).toBe(0)
  })
  it('keeps a small wobble a tap', () => {
    expect(swipeAxis(6, 6)).toBe(null)
    expect(swipeAxis(-20, 5)).toBe('x')
    expect(swipeAxis(5, 20)).toBe('y')
  })
})
