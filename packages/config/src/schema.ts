import { z } from 'zod'

// See docs/ARCHITECTURE.md §8. Every field has a default so a partial
// object always resolves to a complete, renderable config.

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'expected #rrggbb')
const unit = z.number().min(0).max(1)
const text = (max: number) => z.string().max(max)

export const THEMES = ['aurora-peaks', 'starry-night', 'twilight-town', 'golden-candle', 'galaxy-dream'] as const
export const SKY_TYPES = ['aurora', 'starfield', 'gradient'] as const
export const TERRAIN_TYPES = ['mountains', 'forest', 'town', 'none'] as const
export const NEEDLES = ['spruce', 'frost', 'emerald'] as const
export const TOPPERS = ['star', 'snowflake', 'heart'] as const
export const GARLANDS = ['warm', 'candy', 'ice'] as const

export const LIMITS = {
  photos: 100,
  tracks: 5,
  particles: { min: 1000, max: 10000 },
  ornaments: { min: 0, max: 600 },
} as const

export const TreeConfigSchema = z.object({
  version: z.literal(1),
  theme: z.enum(THEMES),
  sky: z.object({
    type: z.enum(SKY_TYPES),
    colors: z.array(hex).min(1).max(6),
    starDensity: unit,
  }),
  terrain: z.object({
    type: z.enum(TERRAIN_TYPES),
    palette: z.array(hex).min(1).max(8),
    fog: z.object({ color: hex, near: z.number().min(0), far: z.number().min(1) }),
  }),
  tree: z.object({
    primary: hex,
    accent: hex,
    needles: z.enum(NEEDLES),
    particles: z.number().int().min(LIMITS.particles.min).max(LIMITS.particles.max),
    topper: z.enum(TOPPERS),
  }),
  decor: z.object({
    boxes: z.number().int().min(LIMITS.ornaments.min).max(LIMITS.ornaments.max),
    bells: z.number().int().min(LIMITS.ornaments.min).max(LIMITS.ornaments.max),
    boxColors: z.tuple([hex, hex]),
    bellColor: hex,
    garland: z.enum(GARLANDS),
  }),
  weather: z.object({ snow: unit }),
  effects: z.object({ bloom: unit, lite: z.boolean() }),
  text: z.object({
    pageTitle: text(40),
    name: text(24),
    message: text(120),
    introText: text(40),
    countdown: z.object({
      enabled: z.boolean(),
      target: z.union([z.literal('christmas'), z.string().datetime({ offset: true })]),
      label: text(20),
    }),
  }),
  gallery: z.object({
    photos: z.array(z.object({ assetId: z.string().min(1).max(64), caption: text(60) })).max(LIMITS.photos),
  }),
  audio: z.object({
    tracks: z.array(z.object({ assetId: z.string().min(1).max(64), title: text(60) })).max(LIMITS.tracks),
  }),
})

export type TreeConfig = z.infer<typeof TreeConfigSchema>
export type ThemeId = (typeof THEMES)[number]

/** Deep-partial shape accepted for theme presets and user overrides. */
export type TreeConfigPatch = DeepPartial<TreeConfig>
type DeepPartial<T> = T extends readonly unknown[]
  ? T
  : T extends object
    ? { [K in keyof T]?: DeepPartial<T[K]> }
    : T
