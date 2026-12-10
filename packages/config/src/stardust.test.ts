import { describe, expect, it } from 'vitest'
import { stardustShares } from './stardust'

const tree = { primaryEnabled: true, primaryShare: 0.55, accentEnabled: true, accentShare: 0.35 }
const close = (shares: Record<string, number>, expected: Record<string, number>) =>
  Object.entries(expected).forEach(([k, v]) => expect(shares[k]).toBeCloseTo(v, 6))

describe('stardustShares', () => {
  it('gives the rest to warm white and pale blue at 12:8', () => {
    close(stardustShares(tree), { primary: 0.55, accent: 0.35, white: 0.06, blue: 0.04 })
  })
  it('never lets the primary and accent pass 100%', () => {
    close(stardustShares({ ...tree, primaryShare: 0.8, accentShare: 0.6 }), { primary: 0.8, accent: 0.2, white: 0, blue: 0 })
  })
  it('drops a colour that is switched off', () => {
    close(stardustShares({ ...tree, accentEnabled: false }), { primary: 0.55, accent: 0, white: 0.27, blue: 0.18 })
    close(stardustShares({ ...tree, primaryEnabled: false, accentEnabled: false }), { primary: 0, accent: 0, white: 0.6, blue: 0.4 })
  })
})
