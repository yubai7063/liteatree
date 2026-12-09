import { describe, expect, it } from 'vitest'
import { moonPhase, moonPhaseAt } from './moon'

// Published new and full moons of the season (UTC), e.g. timeanddate.com / USNO.
const NEW = ['2026-12-09T00:52Z', '2027-01-07T20:24Z', '2027-02-06T15:56Z']
const FULL = ['2026-12-24T01:28Z', '2027-01-22T12:17Z', '2027-02-20T23:23Z']

describe('moonPhaseAt', () => {
  it('matches the season’s new and full moons', () => {
    for (const t of NEW) expect(moonPhaseAt(new Date(t)).illumination).toBeLessThan(0.002)
    for (const t of FULL) expect(moonPhaseAt(new Date(t)).illumination).toBeGreaterThan(0.998)
  })

  it('waxes after new moon and wanes after full moon', () => {
    const first = moonPhaseAt(new Date('2026-12-16T00:00Z'))
    expect(first.waxing).toBe(true)
    expect(first.phase).toBeGreaterThan(0.2)
    expect(first.phase).toBeLessThan(0.3)
    const last = moonPhaseAt(new Date('2027-01-01T00:00Z'))
    expect(last.waxing).toBe(false)
    expect(last.phase).toBeGreaterThan(0.75)
  })
})

describe('moonPhase', () => {
  it('uses the Beijing calendar day', () => {
    // 16:30 UTC on Dec 14 is already Dec 15 in Beijing.
    expect(moonPhase(new Date('2026-12-14T16:30Z'))).toEqual(moonPhaseAt(new Date('2026-12-15T20:00+08:00')))
    expect(moonPhase(new Date('2026-12-14T15:30Z'))).toEqual(moonPhaseAt(new Date('2026-12-14T20:00+08:00')))
  })

  it('clamps to the season', () => {
    expect(moonPhase(new Date('2026-06-01T12:00Z'))).toEqual(moonPhase(new Date('2026-12-01T12:00Z')))
    expect(moonPhase(new Date('2027-05-01T12:00Z'))).toEqual(moonPhase(new Date('2027-02-28T12:00Z')))
  })
})
