import { describe, expect, it } from 'vitest'
import { checkSubdomainFormat, configTexts, findSensitive, resolveConfig } from './index'

describe('checkSubdomainFormat', () => {
  it.each([['alice', null], ['a1b', null], ['my-tree-2026', null], ['ab', 'format'], ['-ab', 'format'], ['ab-', 'format'],
    ['Alice', 'format'], ['a--b', 'format'], ['a'.repeat(31), 'format'], ['a'.repeat(30), null], ['admin', 'reserved'], ['www', 'reserved']])(
    '%s → %s', (name, expected) => expect(checkSubdomainFormat(name)).toBe(expected))
})

describe('findSensitive', () => {
  it('matches through spacing, punctuation and full-width letters', () => {
    expect(findSensitive('买 ＢＡＤ-word 吧', ['badword', 'other'])).toEqual(['badword'])
    expect(findSensitive('圣诞快乐', ['badword'])).toEqual([])
  })
  it('ignores empty words', () => expect(findSensitive('anything', ['', ' '])).toEqual([]))
})

describe('configTexts', () => {
  it('lists captions and titles by path', () => {
    const config = resolveConfig({ gallery: { photos: [{ assetId: 'a', caption: 'hi' }] } })
    expect(configTexts(config)).toContainEqual(['gallery.photos.0.caption', 'hi'])
  })
})
