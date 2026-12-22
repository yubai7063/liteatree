import type { ThemeId, TreeConfigPatch } from './schema'
import { SKY_PRESET_LAYERS } from './sky'

// Theme presets sit between defaults and user overrides (ARCHITECTURE §8.1).
// aurora-peaks is the upstream look, so it is identical to the defaults.
// Colour roles for sky layers and terrain.palette are documented in defaults.ts. Each sky is its preset's layer
// values (sky.ts) plus the theme's colours.
export const THEME_PRESETS: Record<ThemeId, TreeConfigPatch> = {
  'aurora-peaks': {},

  // Clear, cold night: no aurora, a dense starfield with a milky band over a pine forest.
  'starry-night': {
    sky: {
      ...SKY_PRESET_LAYERS.starfield,
      horizon: '#0e1a33', zenith: '#02030a',
      stars: { ...SKY_PRESET_LAYERS.starfield.stars, color: '#d6e4ff' },
      aurora: { ...SKY_PRESET_LAYERS.starfield.aurora, colors: ['#0b4f9a', '#4fb4ff', '#2a1f8a'] },
      milkyWay: { ...SKY_PRESET_LAYERS.starfield.milkyWay, colors: ['#1b2c55', '#3a5a9a', '#3b2a70'] },
      glow: { ...SKY_PRESET_LAYERS.starfield.glow, colors: ['#1f3a6a', '#3a5a9a', '#2a2050'] },
    },
    terrain: {
      type: 'forest',
      palette: ['#18264a', '#14203d', '#101a33', '#4a5f80', '#1c2c4c', '#1f2e4c', '#03060f', '#ffd48c'],
      fog: { color: '#121a2e', near: 37, far: 74 },
    },
    tree: { primary: '#d4e8ff', accent: '#8fb8ff', needles: 'frost', topper: 'snowflake' },
    decor: { boxColors: ['#2c4377', '#dfe6f0'], bellColor: '#c8d6e8', garland: 'ice' },
    weather: { snow: 0.225 },
    effects: { bloom: 0.34 },
  },

  // Dusk over a small snowy town: warm horizon glow, lit windows, candy garland.
  'twilight-town': {
    sky: {
      ...SKY_PRESET_LAYERS.gradient,
      horizon: '#3a2a4a', zenith: '#0c0b22',
      stars: { ...SKY_PRESET_LAYERS.gradient.stars, color: '#ffe0c0' },
      aurora: { ...SKY_PRESET_LAYERS.gradient.aurora, colors: ['#8a1f4f', '#ff6fa8', '#5a2a9e'] },
      milkyWay: { ...SKY_PRESET_LAYERS.gradient.milkyWay, colors: ['#3a2a55', '#8a6a9a', '#5a2a5a'] },
      glow: { ...SKY_PRESET_LAYERS.gradient.glow, colors: ['#b8604a', '#e08a5c', '#6a3a7a'] },
    },
    terrain: {
      type: 'town',
      palette: ['#2d2540', '#261f38', '#1e1830', '#6f6585', '#1f1d33', '#3a3550', '#0b0914', '#ffc978'],
      fog: { color: '#2a2238', near: 37, far: 72 },
    },
    tree: { primary: '#ffcf96', accent: '#ff6b7a', needles: 'emerald', topper: 'star' },
    decor: { boxColors: ['#b8344a', '#f0e3c8'], bellColor: '#e8b04a', garland: 'candy' },
    weather: { snow: 0.25 },
    effects: { bloom: 0.33 },
  },

  // Candlelit warmth: dark amber sky, golden glow on the horizon, a heart on top.
  'golden-candle': {
    sky: {
      ...SKY_PRESET_LAYERS.gradient,
      horizon: '#2a1a10', zenith: '#080503',
      stars: { ...SKY_PRESET_LAYERS.gradient.stars, color: '#ffe2b0' },
      aurora: { ...SKY_PRESET_LAYERS.gradient.aurora, colors: ['#6a3a0a', '#e0a040', '#7a2a1a'] },
      milkyWay: { ...SKY_PRESET_LAYERS.gradient.milkyWay, colors: ['#3a2410', '#8a6030', '#4a2a1a'] },
      glow: { ...SKY_PRESET_LAYERS.gradient.glow, colors: ['#8a4a1a', '#c7782e', '#5a2a1a'] },
    },
    terrain: {
      type: 'forest',
      palette: ['#241812', '#1f150f', '#18100b', '#6a5240', '#1d140e', '#2e2219', '#070402', '#ffd48c'],
      fog: { color: '#22160e', near: 37, far: 72 },
    },
    tree: { primary: '#ffd27a', accent: '#ff9a4a', needles: 'spruce', particles: 8000, topper: 'heart' },
    decor: { boxColors: ['#8a2a1c', '#d9b36a'], bellColor: '#f0c060', garland: 'warm' },
    weather: { snow: 0.15 },
    effects: { bloom: 0.45 },
  },

  // Deep space: a tree woven from swirling light strands over a blue-and-gold galaxy disc, with an orbit-ringed star
  // on top. The renderer draws the stardust as galaxy strands for this theme (galaxy.js); with terrain 'none' it also
  // drops the snowfield. Needles, garland, boxes and baubles start switched off but work as in every other theme. The sky is the starfield preset, moonless, its milky way in deep blues.
  'galaxy-dream': {
    sky: {
      ...SKY_PRESET_LAYERS.starfield,
      horizon: '#070b18', zenith: '#010207',
      stars: { ...SKY_PRESET_LAYERS.starfield.stars, color: '#e8eeff' },
      aurora: { ...SKY_PRESET_LAYERS.starfield.aurora, colors: ['#0b4f9a', '#4fb4ff', '#2a1f8a'] },
      milkyWay: { ...SKY_PRESET_LAYERS.starfield.milkyWay, colors: ['#141c3a', '#2a3a6a', '#1c1640'] },
      glow: { ...SKY_PRESET_LAYERS.starfield.glow, colors: ['#1f3a6a', '#3a5a9a', '#2a2050'] },
      moon: { enabled: false },
    },
    terrain: {
      type: 'none',
      palette: ['#05070f', '#05070f', '#04060d', '#151b2c', '#05070f', '#04060c', '#010204', '#ffd48c'],
      fog: { color: '#03050b', near: 40, far: 90 },
    },
    // Silver strands with gold sparkles; a slower spin suits the turning galaxy disc.
    tree: {
      primary: '#eef2ff', accent: '#ffd27a', needles: 'none', particles: 9000, topper: 'orbit',
      primaryBrightness: 0.2, colorMix: 0.6, accentBrightness: 0.5, rotate: { enabled: true, speed: 0.4 }, burstSize: 0.5,
    },
    decor: { boxes: 0, bells: 0, boxColors: ['#2c4377', '#dfe6f0'], bellColor: '#c8d6e8', garland: 'none' },
    weather: { snow: 0.1 },
    effects: { bloom: 0.55 },
  },
}

export const THEME_LABELS: Record<ThemeId, string> = {
  'aurora-peaks': '极光雪山',
  'starry-night': '星空静夜',
  'twilight-town': '暮色小镇',
  'golden-candle': '暖金烛光',
  'galaxy-dream': '鎏金星河',
}
