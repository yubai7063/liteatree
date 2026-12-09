import { describe, expect, it } from 'vitest'
import { formatToken } from './AuthPage'

describe('formatToken', () => {
  it('upper-cases, drops look-alikes and adds dashes', () => {
    expect(formatToken('xmas7kq3m9td2hxrv5pw')).toBe('XMAS-7KQ3-M9TD-2HXR-V5PW')
    expect(formatToken(' XMAS-7KQ3 M9TD')).toBe('XMAS-7KQ3-M9TD')
    expect(formatToken('0O1IL')).toBe('')
    expect(formatToken('XMAS-7KQ3-M9TD-2HXR-V5PW-EXTRA')).toBe('XMAS-7KQ3-M9TD-2HXR-V5PW')
  })
})
