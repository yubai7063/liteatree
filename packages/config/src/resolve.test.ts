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

  it('stored data without effects.lite resolves with lite off and keeps its bloom', () => {
    const config = resolveConfig({ version: 2, theme: 'starry-night', effects: { bloom: 0.8 } })
    expect(config.effects).toEqual({ bloom: 0.8, lite: false })
    expect(resolveConfig({ version: 1, effects: { bloom: 0.2 } }).effects).toEqual({ bloom: 0.2, lite: false })
  })

  it('galaxy-dream is a moonless starfield with no terrain', () => {
    const config = resolveConfig({ theme: 'galaxy-dream' })
    expect(config.sky.moon.enabled).toBe(false)
    expect(config.sky.milkyWay.enabled).toBe(true)
    expect(config.terrain.type).toBe('none')
    expect(config.tree.rotate).toEqual({ enabled: true, speed: 0.4 })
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
    delete old.tree.accentEnabled; delete old.tree.colorMix; delete old.tree.accentBrightness
    delete old.tree.primaryEnabled; delete old.tree.primaryBrightness
    delete old.decor.garlandAccent; delete old.tree.rotate; delete old.tree.assemble; delete old.tree.burstSize; delete old.tree.topperSize; delete old.tree.topperBurst; delete old.audio.autoplay
    const config = resolveConfig({ ...old, theme: 'twilight-town' })
    expect(config.tree).toMatchObject({ accentEnabled: true, colorMix: 0.61, accentBrightness: 0.6 })
    expect(config.tree).toMatchObject({ primaryEnabled: true, primaryBrightness: 0.4 })
    expect(config.decor.garlandAccent).toEqual({ enabled: false, share: 0.4 })
    expect(config.tree.rotate).toEqual({ enabled: true, speed: 0.5 })
    expect(config.tree.assemble).toBe(true)
    expect(config.tree.burstSize).toBe(0.5)
    expect(config.tree.topperSize).toBe(1)
    expect(config.tree.topperBurst).toBe(1)
    expect(config.audio.autoplay).toBe(true)
  })

  it('bounds the colour mix', () => {
    expect(resolveConfig({ tree: { colorMix: 1 } }).tree.colorMix).toBe(1)
    expect(() => resolveConfig({ tree: { colorMix: 1.01 } })).toThrow()
    expect(() => resolveConfig({ decor: { garlandAccent: { share: 1.2 } } })).toThrow()
    expect(() => resolveConfig({ tree: { assemble: 'yes' } })).toThrow()
    expect(() => resolveConfig({ tree: { burstSize: 1.1 } })).toThrow()
    expect(() => resolveConfig({ tree: { topperSize: 2.1 } })).toThrow()
    expect(() => resolveConfig({ tree: { topperBurst: 2.1 } })).toThrow()
  })

  it('reads an old countdown without mode as a countdown', () => {
    const config = resolveConfig({ text: { countdown: { enabled: true, target: '2027-01-01T00:00:00+08:00', label: '距离新年' } } })
    expect(config.text.countdown).toEqual({ enabled: true, mode: 'countdown', target: '2027-01-01T00:00:00+08:00', label: '距离新年', suffix: '', units: 'days' })
  })

  it('defaults the text font for older data and rejects unknown fonts', () => {
    expect(resolveConfig({ text: { message: '圣诞快乐' } }).text.font).toBe('sans')
    expect(resolveConfig({ text: { font: 'kai' } }).text.font).toBe('kai')
    expect(resolveConfig({ text: { font: 'hand' } }).text.font).toBe('hand')
    expect(() => resolveConfig({ text: { font: 'comic' } })).toThrow()
  })

  it('accepts an elapsed counter and rejects unknown modes and units', () => {
    const counter = { mode: 'elapsed', target: '2021-05-20T13:14:00+08:00', label: '我们已经在一起', suffix: '啦', units: 'years' }
    expect(resolveConfig({ text: { countdown: counter } }).text.countdown).toMatchObject(counter)
    expect(() => resolveConfig({ text: { countdown: { mode: 'up' } } })).toThrow()
    expect(() => resolveConfig({ text: { countdown: { units: 'weeks' } } })).toThrow()
    expect(() => resolveConfig({ text: { countdown: { suffix: '啦啦啦啦啦啦啦' } } })).toThrow()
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
