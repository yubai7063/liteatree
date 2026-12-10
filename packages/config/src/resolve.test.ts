import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, THEMES, TreeConfigSchema, mergeDeep, resolveConfig, safeResolveConfig } from './index'

describe('TreeConfig', () => {
  it('defaults are valid', () => {
    expect(TreeConfigSchema.parse(DEFAULT_CONFIG)).toEqual(DEFAULT_CONFIG)
  })

  it('every theme resolves to a valid config', () => {
    for (const theme of THEMES) expect(resolveConfig({ theme }).theme).toBe(theme)
  })

  it('themes produce distinct scenes', () => {
    const scenes = THEMES.map(theme => {
      const c = resolveConfig({ theme })
      return JSON.stringify([c.sky, c.terrain.type, c.tree.topper, c.decor.garland])
    })
    expect(new Set(scenes).size).toBe(THEMES.length)
  })

  it('user overrides win over the theme preset', () => {
    const config = resolveConfig({ theme: 'golden-candle', tree: { topper: 'star' } })
    expect(config.tree.topper).toBe('star')
    expect(config.sky.glow.enabled).toBe(true)
  })

  it('empty overrides give the defaults', () => {
    expect(resolveConfig()).toEqual(DEFAULT_CONFIG)
  })

  it('overrides merge deeply and arrays replace', () => {
    const config = resolveConfig({
      tree: { primary: '#ffffff' },
      decor: { boxColors: ['#000000', '#111111'] },
      text: { countdown: { enabled: false } },
    })
    expect(config.tree.primary).toBe('#ffffff')
    expect(config.tree.accent).toBe(DEFAULT_CONFIG.tree.accent)
    expect(config.decor.boxColors).toEqual(['#000000', '#111111'])
    expect(config.text.countdown).toEqual({ ...DEFAULT_CONFIG.text.countdown, enabled: false })
  })

  it('rejects invalid values', () => {
    expect(() => resolveConfig({ tree: { primary: 'red' } })).toThrow()
    expect(() => resolveConfig({ tree: { particles: 999999 } })).toThrow()
    expect(safeResolveConfig({ weather: { snow: 3 } })).toEqual({ config: DEFAULT_CONFIG, ok: false })
  })

  it('fills the accent and garland fields on data saved before they existed', () => {
    const old = structuredClone(DEFAULT_CONFIG) as any
    delete old.tree.accentEnabled; delete old.tree.accentShare; delete old.tree.accentBrightness
    delete old.tree.primaryEnabled; delete old.tree.primaryShare; delete old.tree.primaryBrightness
    delete old.decor.garlandAccent; delete old.tree.rotate; delete old.tree.assemble; delete old.tree.burstSize; delete old.audio.autoplay
    const config = resolveConfig({ ...old, theme: 'twilight-town' })
    expect(config.tree).toMatchObject({ accentEnabled: true, accentShare: 0.35, accentBrightness: 0.6 })
    expect(config.tree).toMatchObject({ primaryEnabled: true, primaryShare: 0.55, primaryBrightness: 0.4 })
    expect(config.decor.garlandAccent).toEqual({ enabled: false, share: 0.4 })
    expect(config.tree.rotate).toEqual({ enabled: true, speed: 0.5 })
    expect(config.tree.assemble).toBe(true)
    expect(config.tree.burstSize).toBe(0.5)
    expect(config.audio.autoplay).toBe(true)
  })

  it('bounds the primary and accent shares', () => {
    expect(resolveConfig({ tree: { accentShare: 0.6 } }).tree.accentShare).toBe(0.6)
    expect(() => resolveConfig({ tree: { accentShare: 0.61 } })).toThrow()
    expect(resolveConfig({ tree: { primaryShare: 0.8 } }).tree.primaryShare).toBe(0.8)
    expect(() => resolveConfig({ tree: { primaryShare: 0.81 } })).toThrow()
    expect(() => resolveConfig({ decor: { garlandAccent: { share: 1.2 } } })).toThrow()
    expect(() => resolveConfig({ tree: { assemble: 'yes' } })).toThrow()
    expect(() => resolveConfig({ tree: { burstSize: 1.1 } })).toThrow()
  })

  it('accepts an ISO countdown target', () => {
    const config = resolveConfig({ text: { countdown: { target: '2027-01-01T00:00:00+08:00' } } })
    expect(config.text.countdown.target).toBe('2027-01-01T00:00:00+08:00')
  })

  it('mergeDeep does not mutate its inputs', () => {
    const base = { a: { b: 1 } }
    mergeDeep(base, { a: { b: 2 } })
    expect(base.a.b).toBe(1)
  })
})
