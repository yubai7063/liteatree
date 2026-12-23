import { z } from 'zod'

// See docs/ARCHITECTURE.md §8. Every field has a default so a partial
// object always resolves to a complete, renderable config.

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'expected #rrggbb')
const unit = z.number().min(0).max(1)
const text = (max: number) => z.string().max(max)
const triple = z.tuple([hex, hex, hex])

export const COUNTER_MODES = ['countdown', 'elapsed'] as const
/** days: 520 天 · years: 1 年 155 天 · clock: 天 时 分 秒 */
export const ELAPSED_UNITS = ['days', 'years', 'clock'] as const

/** Chinese font of the greeting (and of a Chinese page title). sans is the visitor's system font (viewer fonts.ts). */
export const TEXT_FONTS = ['sans', 'serif', 'kai', 'brush', 'hand'] as const

export const THEMES = ['aurora-peaks', 'starry-night', 'twilight-town', 'golden-candle', 'galaxy-dream'] as const
/** Sky presets: each fills the layer switches and sliders below (see sky.ts). Version 1 stored one of these as `sky.type`. */
export const SKY_PRESETS = ['aurora', 'starfield', 'gradient'] as const
export const TERRAIN_TYPES = ['mountains', 'forest', 'town', 'none'] as const
/** none hides the needles and the trunk, leaving the stardust (or 鎏金星河's light strands) as the tree. */
export const NEEDLES = ['spruce', 'frost', 'emerald', 'none'] as const
export const TOPPERS = ['star', 'snowflake', 'heart', 'orbit'] as const
export const GARLANDS = ['warm', 'candy', 'ice', 'none'] as const

export const LIMITS = {
  photos: 100,
  tracks: 5,
  particles: { min: 1000, max: 10000 },
  strands: { min: 3000, max: 40000 },
  topperSize: { min: 0.5, max: 2 },
  topperBurst: { min: 0.3, max: 2 },
  ornaments: { min: 0, max: 600 },
} as const

export const TreeConfigSchema = z.object({
  version: z.literal(3),
  theme: z.enum(THEMES),
  // Four layers that blend together, plus the moon (ARCHITECTURE §8). Colours are raw shader values ×255.
  sky: z.object({
    horizon: hex,
    zenith: hex,
    stars: z.object({
      enabled: z.boolean(),
      density: unit,
      brightness: unit,
      size: unit,
      color: hex,
      twinkle: z.boolean(),
      twinkleSpeed: unit,
    }),
    aurora: z.object({ enabled: z.boolean(), intensity: unit, height: unit, tilt: unit, colors: triple }),
    milkyWay: z.object({ enabled: z.boolean(), intensity: unit, tilt: unit, colors: triple }),
    glow: z.object({ enabled: z.boolean(), intensity: unit, height: unit, colors: triple }),
    moon: z.object({ enabled: z.boolean() }),
  }),
  terrain: z.object({
    type: z.enum(TERRAIN_TYPES),
    palette: z.array(hex).min(1).max(8),
    fog: z.object({ color: hex, near: z.number().min(0), far: z.number().min(1) }),
  }),
  tree: z.object({
    primary: hex,
    accent: hex,
    // Primary stardust, set like the accent's below (brightness 0 = the upstream primary).
    primaryEnabled: z.boolean(),
    primaryBrightness: unit,
    // Accent stardust: a switch, its share of the particles and its brightness (0 = the upstream look).
    accentEnabled: z.boolean(),
    // The primary's share of the coloured stardust (80%, stardust.ts); the accent takes 1 − colorMix.
    colorMix: unit,
    accentBrightness: unit,
    needles: z.enum(NEEDLES),
    particles: z.number().int().min(LIMITS.particles.min).max(LIMITS.particles.max),
    // 鎏金星河 only: light points weaving the body of the tree, in place of `particles` (renderer galaxy.js).
    strands: z.number().int().min(LIMITS.strands.min).max(LIMITS.strands.max),
    topper: z.enum(TOPPERS),
    // Scale of the topper, 1 = the upstream size. It grows upwards from the tip of the tree.
    topperSize: z.number().min(LIMITS.topperSize.min).max(LIMITS.topperSize.max),
    // Auto-rotation; speed 0..1 maps to 0.03..0.48 rad/s, 0.5 being the upstream 0.12 (renderer tree.js).
    rotate: z.object({ enabled: z.boolean(), speed: unit }),
    // Opening animation: stardust, baubles and gifts swirl in and assemble the tree. Off shows the finished tree at once.
    assemble: z.boolean(),
    // Reach scale of the topper particle burst at the end of the opening (1 = full-screen default, renderer scene.js).
    topperBurst: z.number().min(LIMITS.topperBurst.min).max(LIMITS.topperBurst.max),
    // Size of the burst ball: 0..1 scales its core and outer shell by 0.9..1.8 (renderer scene.js sizeBurst).
    burstSize: unit,
  }),
  decor: z.object({
    boxes: z.number().int().min(LIMITS.ornaments.min).max(LIMITS.ornaments.max),
    bells: z.number().int().min(LIMITS.ornaments.min).max(LIMITS.ornaments.max),
    boxColors: z.tuple([hex, hex]),
    bellColor: hex,
    garland: z.enum(GARLANDS),
    // This share of the garland's bulbs takes tree.accent, coloured bulbs first (renderer tree.js).
    garlandAccent: z.object({ enabled: z.boolean(), share: unit }),
  }),
  weather: z.object({ snow: unit }),
  // lite forces the renderer's lite path for every visitor (fewer particles, no bloom, capped snow).
  effects: z.object({ bloom: unit, lite: z.boolean() }),
  text: z.object({
    pageTitle: text(40),
    name: text(24),
    message: text(120),
    font: z.enum(TEXT_FONTS),
    introText: text(40),
    // 纪念日: counts down to target, or ('elapsed') up from a past date. label goes before the number,
    // suffix after it (elapsed only); units picks how elapsed time is shown.
    countdown: z.object({
      enabled: z.boolean(),
      mode: z.enum(COUNTER_MODES),
      target: z.union([z.literal('christmas'), z.string().datetime({ offset: true })]),
      label: text(20),
      suffix: text(6),
      units: z.enum(ELAPSED_UNITS),
    }),
  }),
  gallery: z.object({
    photos: z.array(z.object({ assetId: z.string().min(1).max(64), caption: text(60) })).max(LIMITS.photos),
  }),
  audio: z.object({
    // Try to play on arrival; a blocked attempt starts on the visitor's first tap instead.
    autoplay: z.boolean(),
    tracks: z.array(z.object({ assetId: z.string().min(1).max(64), title: text(60) })).max(LIMITS.tracks),
  }),
})

export type TreeConfig = z.infer<typeof TreeConfigSchema>
export type TextFont = (typeof TEXT_FONTS)[number]
export type ThemeId = (typeof THEMES)[number]
export type SkyPresetId = (typeof SKY_PRESETS)[number]
export type SkyConfig = TreeConfig['sky']

/** Deep-partial shape accepted for theme presets and user overrides. */
export type TreeConfigPatch = DeepPartial<TreeConfig>
type DeepPartial<T> = T extends readonly unknown[]
  ? T
  : T extends object
    ? { [K in keyof T]?: DeepPartial<T[K]> }
    : T
