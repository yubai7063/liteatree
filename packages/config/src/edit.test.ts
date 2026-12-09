import { describe, expect, it } from 'vitest'
import { applyTheme, changedFields } from './edit'
import { resolveConfig } from './resolve'
import { THEME_PRESETS } from './themes'

describe('applyTheme', () => {
  it('resets scene and colours to the preset, keeps text, photos and music', () => {
    const mine = resolveConfig({
      tree: { primary: '#123456', particles: 2000 },
      text: { name: '小雨' },
      gallery: { photos: [{ assetId: 'a', caption: '海边' }] },
    })
    const next = applyTheme(mine, 'starry-night')
    expect(next.theme).toBe('starry-night')
    expect(next.sky).toEqual(resolveConfig({ theme: 'starry-night' }).sky)
    expect(next.tree.primary).toBe(THEME_PRESETS['starry-night'].tree!.primary)
    expect(next.tree.particles).toBe(6000)
    expect(next.text.name).toBe('小雨')
    expect(next.gallery.photos).toHaveLength(1)
    expect(resolveConfig(next)).toEqual(next)
  })
})

describe('changedFields', () => {
  it('lists differing leaves, one per photo', () => {
    const a = resolveConfig({})
    expect(changedFields(a, null)).toEqual([])
    expect(changedFields(a, a)).toEqual([])
    const b = resolveConfig({
      text: { name: '小雨' },
      sky: { horizon: '#000000' },
      gallery: { photos: [{ assetId: 'a', caption: '' }, { assetId: 'b', caption: '' }] },
    })
    expect(changedFields(b, a).sort()).toEqual(['gallery.photos.0', 'gallery.photos.1', 'sky.horizon', 'text.name'])
  })
})
