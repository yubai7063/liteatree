import { describe, expect, it } from 'vitest'
import { DEFAULT_CONFIG, SKY_PRESETS, THEMES, applySkyPreset, matchSkyPreset, resolveConfig, THEME_SKY, upgradeConfig } from './index'

// A complete version 1 config as stored before sky layers (themes.ts @3192840, golden-candle).
const V1 = {
  ...DEFAULT_CONFIG,
  version: 1,
  theme: 'golden-candle',
  sky: { type: 'gradient', colors: ['#2a1a10', '#080503', '#8a4a1a', '#c7782e', '#5a2a1a', '#ffe2b0'], starDensity: 0.35 },
}

describe('sky presets', () => {
  it('every theme sky is its preset', () => {
    for (const theme of THEMES) expect(matchSkyPreset(resolveConfig({ theme }).sky)).toBe(THEME_SKY[theme])
  })

  it('applying a preset keeps colours and the moon, and fine-tuning leaves the preset', () => {
    const sky = { ...DEFAULT_CONFIG.sky, moon: { enabled: false } }
    const next = applySkyPreset(sky, 'starfield')
    expect(matchSkyPreset(next)).toBe('starfield')
    expect(next.milkyWay.enabled).toBe(true)
    expect(next.aurora.enabled).toBe(false)
    expect(next.aurora.colors).toEqual(sky.aurora.colors)
    expect(next.moon.enabled).toBe(false)
    expect(matchSkyPreset({ ...next, aurora: { ...next.aurora, enabled: true } })).toBeNull()
    for (const id of SKY_PRESETS) expect(matchSkyPreset(applySkyPreset(next, id))).toBe(id)
  })
})

describe('upgradeConfig', () => {
  it('maps a version 1 sky type onto its preset, colours in their roles', () => {
    const config = resolveConfig(V1)
    expect(config.version).toBe(3)
    expect(matchSkyPreset({ ...config.sky, stars: { ...config.sky.stars, density: 0.32 } })).toBe('gradient')
    expect(config.sky.horizon).toBe('#2a1a10')
    expect(config.sky.zenith).toBe('#080503')
    expect(config.sky.glow.colors).toEqual(['#8a4a1a', '#c7782e', '#5a2a1a'])
    expect(config.sky.stars.color).toBe('#ffe2b0')
    expect(config.sky.stars.density).toBe(0.34)
    expect(config.sky.moon.enabled).toBe(true)
  })

  it('maps each version 1 type to its own layer', () => {
    const colors = ['#000001', '#000002', '#000003', '#000004', '#000005', '#000006']
    const starfield = resolveConfig({ ...V1, theme: 'aurora-peaks', sky: { type: 'starfield', colors, starDensity: 1 } }).sky
    expect(matchSkyPreset(starfield)).toBeNull() // its own star density
    expect(starfield.milkyWay).toMatchObject({ enabled: true, colors: ['#000003', '#000004', '#000005'] })
    expect(starfield.aurora.enabled).toBe(false)
    expect(starfield.stars.density).toBe(0.6)
    const aurora = resolveConfig({ ...V1, sky: { type: 'aurora', colors: ['#111111', '#222222'], starDensity: 0.5 } }).sky
    expect(matchSkyPreset(aurora)).toBe('aurora')
    expect(aurora.aurora.colors).toEqual(['#222222', '#222222', '#222222'])
  })

  it('upgrades partial version 1 data such as the viewer fixtures', () => {
    expect(resolveConfig({ version: 1, theme: 'starry-night' })).toEqual(resolveConfig({ theme: 'starry-night' }))
    expect(resolveConfig({ version: 1, sky: { colors: ['#000000'] } }).sky.horizon).toBe('#000000')
  })

  it('halves version 1 snow onto the wider scale, and only version 1', () => {
    expect(resolveConfig({ ...V1, weather: { snow: 1 } }).weather.snow).toBe(0.5)
    expect(resolveConfig({ ...V1, weather: { snow: 0.7 } }).weather.snow).toBe(0.35)
    expect(resolveConfig({ weather: { snow: 1 } }).weather.snow).toBe(1)
  })

  it('gives version 1 aurora the upstream tilt', () => {
    expect(resolveConfig(V1).sky.aurora.tilt).toBe(0.35)
  })

  it('keeps the look of 鎏金星河 trees saved before its decorations worked', () => {
    const saved = resolveConfig({ theme: 'galaxy-dream', tree: { primary: '#ffb3d1', needles: 'frost', topper: 'star', particles: 7000 }, decor: { boxes: 220, bells: 220, garland: 'ice' } })
    const config = resolveConfig({ ...saved, version: 2 })
    expect(config.tree).toMatchObject({ primary: '#ffb3d1', needles: 'none', topper: 'orbit', strands: 7000 })
    expect(config.decor).toMatchObject({ boxes: 0, bells: 0, garland: 'none' })
    // Once upgraded, choices stick.
    expect(resolveConfig(saved)).toEqual(saved)
    // Other themes only change version.
    const classic = resolveConfig({ theme: 'starry-night' })
    expect(resolveConfig({ ...classic, version: 2 })).toEqual(classic)
  })

  it('leaves current data alone', () => {
    const current = resolveConfig({ theme: 'twilight-town' })
    expect(upgradeConfig(current)).toBe(current)
    expect(upgradeConfig('nope')).toBe('nope')
  })
})
