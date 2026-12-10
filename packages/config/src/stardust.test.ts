import { describe, expect, it } from 'vitest'
import { stardustShares, upgradeColorMix } from './stardust'
import { resolveConfig } from './resolve'

const tree = { primaryEnabled: true, accentEnabled: true, colorMix: 0.6 }
const close = (shares: Record<string, number>, expected: Record<string, number>) =>
  Object.entries(expected).forEach(([k, v]) => expect(shares[k]).toBeCloseTo(v, 6))

describe('stardustShares', () => {
  it('splits the coloured 80% by colorMix and keeps warm white and pale blue at 12% and 8%', () => {
    close(stardustShares(tree), { primary: 0.48, accent: 0.32, white: 0.12, blue: 0.08 })
    close(stardustShares({ ...tree, colorMix: 1 }), { primary: 0.8, accent: 0, white: 0.12, blue: 0.08 })
  })
  it('gives the whole coloured part to the colour left on', () => {
    close(stardustShares({ ...tree, accentEnabled: false }), { primary: 0.8, accent: 0, white: 0.12, blue: 0.08 })
    close(stardustShares({ ...tree, primaryEnabled: false }), { primary: 0, accent: 0.8, white: 0.12, blue: 0.08 })
  })
  it('is only warm white and pale blue with both colours off', () => {
    close(stardustShares({ ...tree, primaryEnabled: false, accentEnabled: false }), { primary: 0, accent: 0, white: 0.6, blue: 0.4 })
  })
})

describe('upgradeColorMix', () => {
  it('keeps the ratio of the old separate shares', () => {
    expect(resolveConfig({ tree: { primaryShare: 0.55, accentShare: 0.35 } }).tree.colorMix).toBe(0.61)
    // The accent used to be clipped to 1 − primary.
    expect(resolveConfig({ tree: { primaryShare: 0.8, accentShare: 0.6 } }).tree.colorMix).toBe(0.8)
    // Before the primary controls the primary had 62/82 of what the accent left.
    expect(resolveConfig({ tree: { accentShare: 0.35 } }).tree.colorMix).toBe(0.58)
  })
  it('leaves colorMix alone when present and drops the old keys', () => {
    expect(upgradeColorMix({ tree: { colorMix: 0.3, primaryShare: 0.5 } })).toEqual({ tree: { colorMix: 0.3 } })
    expect(resolveConfig({ tree: { colorMix: 0.3 } }).tree.colorMix).toBe(0.3)
  })
})
