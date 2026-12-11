import { describe, expect, it } from 'vitest'
import { fitWithin } from './image'

describe('fitWithin', () => {
  it('scales the long edge down and keeps the ratio', () => {
    expect(fitWithin(4032, 3024, 2560)).toEqual({ width: 2560, height: 1920 })
    expect(fitWithin(3024, 4032, 512)).toEqual({ width: 384, height: 512 })
  })
  it('never upscales', () => {
    expect(fitWithin(800, 600, 2560)).toEqual({ width: 800, height: 600 })
  })
})
