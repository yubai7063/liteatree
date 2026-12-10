import { describe, expect, it } from 'vitest'
import { countdown, elapsed } from './countdown'

const at=iso=>new Date(iso)

describe('elapsed', () => {
  it('counts whole days, years and a clock since the start', () => {
    const result=elapsed(at('2026-12-10T12:30:15+08:00'),'2025-06-10T00:00:00+08:00')
    expect(result.days).toBe(548)
    expect(result.years).toBe(1)
    expect(result.yearDays).toBe(183)
    expect(result.clock).toEqual([548,12,30,15])
  })

  it('does not count a year before the anniversary minute', () => {
    const result=elapsed(at('2026-12-10T09:59:00+08:00'),'2025-12-10T10:00:00+08:00')
    expect(result.years).toBe(0)
    expect(result.yearDays).toBe(364)
    expect(elapsed(at('2026-12-10T10:00:00+08:00'),'2025-12-10T10:00:00+08:00')).toMatchObject({years:1,yearDays:0,days:365})
  })

  it('treats a future start as zero', () => {
    expect(elapsed(at('2026-12-10T00:00:00+08:00'),'2027-01-01T00:00:00+08:00')).toEqual({days:0,years:0,yearDays:0,clock:[0,0,0,0]})
  })
})

describe('countdown', () => {
  it('stops at zero once a custom target has passed', () => {
    expect(countdown(at('2026-12-10T00:00:00+08:00'),'2026-12-01T00:00:00+08:00')).toEqual({festive:true,values:[0,0,0,0]})
  })
})
