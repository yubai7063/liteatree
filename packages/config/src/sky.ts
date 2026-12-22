import { LIMITS, SKY_PRESETS, THEMES, type SkyConfig, type SkyPresetId, type ThemeId } from './schema'

// The sky is four layers that blend (stars, aurora, milky way, horizon glow) plus the moon. The three sky types of
// version 1 are now presets: picking one fills the layer switches and sliders below and leaves every colour alone.

type Layers = {
  stars: Pick<SkyConfig['stars'], 'enabled' | 'density' | 'brightness' | 'size' | 'twinkle' | 'twinkleSpeed'>
  aurora: Pick<SkyConfig['aurora'], 'enabled' | 'intensity' | 'height' | 'tilt'>
  milkyWay: Pick<SkyConfig['milkyWay'], 'enabled' | 'intensity' | 'tilt'>
  glow: Pick<SkyConfig['glow'], 'enabled' | 'intensity' | 'height'>
}

const off = { enabled: false, intensity: 0.5 }
// Slider midpoints (intensity 0.5, height 0.5, brightness 0.35, size 0.3, aurora tilt 0.35) reproduce the version 1 shader exactly.
const auroraOff = { enabled: false, intensity: 0.5, height: 0.5, tilt: 0.35 }
const stars = { enabled: true, brightness: 0.35, size: 0.3, twinkle: false, twinkleSpeed: 0.4 }
export const SKY_PRESET_LAYERS: Record<SkyPresetId, Layers> = {
  aurora: {
    stars: { ...stars, density: 0.4 },
    aurora: { ...auroraOff, enabled: true },
    milkyWay: { ...off, tilt: 0.75 },
    glow: { ...off, height: 0.5 },
  },
  starfield: {
    stars: { ...stars, density: 0.56, twinkle: true, twinkleSpeed: 0.35 },
    aurora: auroraOff,
    milkyWay: { enabled: true, intensity: 0.5, tilt: 0.75 },
    glow: { ...off, height: 0.5 },
  },
  gradient: {
    stars: { ...stars, density: 0.32 },
    aurora: auroraOff,
    milkyWay: { ...off, tilt: 0.75 },
    glow: { enabled: true, intensity: 0.5, height: 0.5 },
  },
}

export const SKY_PRESET_LABELS: Record<SkyPresetId, string> = { aurora: '极光', starfield: '星空', gradient: '渐变' }

/** Fills the preset's switches and sliders, keeps colours and the moon. */
export function applySkyPreset(sky: SkyConfig, preset: SkyPresetId): SkyConfig {
  const p = SKY_PRESET_LAYERS[preset]
  return {
    ...sky,
    stars: { ...sky.stars, ...p.stars },
    aurora: { ...sky.aurora, ...p.aurora },
    milkyWay: { ...sky.milkyWay, ...p.milkyWay },
    glow: { ...sky.glow, ...p.glow },
  }
}

/** The preset whose values the sky still has, or null once the user has fine-tuned it. */
export function matchSkyPreset(sky: SkyConfig): SkyPresetId | null {
  return SKY_PRESETS.find(id => JSON.stringify(applySkyPreset(sky, id)) === JSON.stringify(sky)) ?? null
}

/** The preset each theme's sky is built from; also the type assumed for version 1 data that names none. */
export const THEME_SKY: Record<ThemeId, SkyPresetId> = {
  'aurora-peaks': 'aurora',
  'starry-night': 'starfield',
  'twilight-town': 'gradient',
  'golden-candle': 'gradient',
  'galaxy-dream': 'starfield',
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Version 1 starDensity spans the middle of the wider version 2 range: 0 → 0.2, 1 → 0.6. */
export const legacyStarDensity = (d: number) => Math.round((0.2 + 0.4 * d) * 1000) / 1000

/**
 * Version 1 sky `{ type, colors[6], starDensity }` → a version 2 sky patch: the type's preset values, its six colours
 * in their roles (horizon, zenith, three for the type's own layer, stars), and the star density on the new scale.
 * Missing colours repeat the last one, as the version 1 renderer did. Layers the old type did not use keep the theme's colours.
 */
function legacySky(old: Record<string, unknown>, theme: ThemeId): Record<string, unknown> {
  const type: SkyPresetId = SKY_PRESETS.includes(old.type as SkyPresetId) ? (old.type as SkyPresetId) : THEME_SKY[theme]
  const layers = SKY_PRESET_LAYERS[type]
  const sky: Record<string, unknown> = {
    stars: { ...layers.stars },
    aurora: { ...layers.aurora },
    milkyWay: { ...layers.milkyWay },
    glow: { ...layers.glow },
  }
  const stars = sky.stars as Record<string, unknown>
  if (typeof old.starDensity === 'number') stars.density = legacyStarDensity(old.starDensity)
  const colors = Array.isArray(old.colors) ? old.colors : []
  if (colors.length) {
    const at = (i: number) => colors[Math.min(i, colors.length - 1)]
    sky.horizon = at(0)
    sky.zenith = at(1)
    stars.color = at(5)
    const own = type === 'aurora' ? 'aurora' : type === 'starfield' ? 'milkyWay' : 'glow'
    ;(sky[own] as Record<string, unknown>).colors = [at(2), at(3), at(4)]
  }
  return sky
}

/** Version 1 snow 0..1 (0–2000 flakes) → version 2, where 0.5 is 2000 flakes. */
export const legacySnow = (s: number) => Math.round(s * 500) / 1000

const LEGACY_SKY_KEYS = ['type', 'colors', 'starDensity']

/**
 * Version 2 鎏金星河 ignored these settings and always drew bare strands under the orbit topper, whatever was stored.
 * Version 3 honours them, so older data is set to what it looked like. The strands had no setting of their own and
 * followed `particles`.
 */
function legacyGalaxy(raw: Record<string, unknown>): Record<string, unknown> {
  const part = (value: unknown) => (isPlainObject(value) ? value : {})
  const tree = part(raw.tree)
  const strands = typeof tree.particles === 'number' ? { strands: Math.max(LIMITS.strands.min, tree.particles) } : {}
  return {
    ...raw,
    tree: { ...tree, ...strands, needles: 'none', topper: 'orbit' },
    decor: { ...part(raw.decor), boxes: 0, bells: 0, garland: 'none' },
  }
}

/**
 * Upgrades stored or incoming config data to the current version before it is merged and validated.
 * Version 1 differs in `sky` and in the scale of `weather.snow`, versions 1 and 2 in 鎏金星河 (legacyGalaxy).
 * Data without a version is current unless its sky is version 1's. Anything that isn't an object passes through for
 * the schema to reject.
 */
export function upgradeConfig(raw: unknown): unknown {
  if (!isPlainObject(raw)) return raw
  const sky = raw.sky
  const legacySkyData = isPlainObject(sky) && LEGACY_SKY_KEYS.some(key => key in sky)
  const old = raw.version === 1 || raw.version === 2
  if (!old && !legacySkyData) return raw
  const theme: ThemeId = THEMES.includes(raw.theme as ThemeId) ? (raw.theme as ThemeId) : 'aurora-peaks'
  const out: Record<string, unknown> = { ...(old && theme === 'galaxy-dream' ? legacyGalaxy(raw) : raw), version: 3 }
  if (legacySkyData) out.sky = legacySky(sky, theme)
  // Version 2 doubled the snow scale: the old maximum sits at 0.5, so halving keeps the same number of flakes.
  const weather = raw.weather
  if (raw.version === 1 && isPlainObject(weather) && typeof weather.snow === 'number') {
    out.weather = { ...weather, snow: legacySnow(weather.snow) }
  }
  return out
}
