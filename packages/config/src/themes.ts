import type { ThemeId, TreeConfigPatch } from './schema'

// Theme presets sit between defaults and user overrides (ARCHITECTURE §8.1).
// aurora-peaks is the upstream look, so it is identical to the defaults.
// Colour roles for sky.colors and terrain.palette are documented in defaults.ts.
export const THEME_PRESETS: Record<ThemeId, TreeConfigPatch> = {
  'aurora-peaks': {},

  // Clear, cold night: no aurora, a dense starfield with a milky band over a pine forest.
  'starry-night': {
    sky: { type: 'starfield', colors: ['#0e1a33', '#02030a', '#1b2c55', '#3a5a9a', '#3b2a70', '#d6e4ff'], starDensity: 0.9 },
    terrain: {
      type: 'forest',
      palette: ['#18264a', '#14203d', '#101a33', '#4a5f80', '#1c2c4c', '#1f2e4c', '#03060f', '#ffd48c'],
      fog: { color: '#121a2e', near: 37, far: 74 },
    },
    tree: { primary: '#d4e8ff', accent: '#8fb8ff', needles: 'frost', topper: 'snowflake' },
    decor: { boxColors: ['#2c4377', '#dfe6f0'], bellColor: '#c8d6e8', garland: 'ice' },
    weather: { snow: 0.45 },
    effects: { bloom: 0.34 },
  },

  // Dusk over a small snowy town: warm horizon glow, lit windows, candy garland.
  'twilight-town': {
    sky: { type: 'gradient', colors: ['#3a2a4a', '#0c0b22', '#b8604a', '#e08a5c', '#6a3a7a', '#ffe0c0'], starDensity: 0.3 },
    terrain: {
      type: 'town',
      palette: ['#2d2540', '#261f38', '#1e1830', '#6f6585', '#1f1d33', '#3a3550', '#0b0914', '#ffc978'],
      fog: { color: '#2a2238', near: 37, far: 72 },
    },
    tree: { primary: '#ffcf96', accent: '#ff6b7a', needles: 'emerald', topper: 'star' },
    decor: { boxColors: ['#b8344a', '#f0e3c8'], bellColor: '#e8b04a', garland: 'candy' },
    weather: { snow: 0.5 },
    effects: { bloom: 0.33 },
  },

  // Candlelit warmth: dark amber sky, golden glow on the horizon, a heart on top.
  'golden-candle': {
    sky: { type: 'gradient', colors: ['#2a1a10', '#080503', '#8a4a1a', '#c7782e', '#5a2a1a', '#ffe2b0'], starDensity: 0.35 },
    terrain: {
      type: 'forest',
      palette: ['#241812', '#1f150f', '#18100b', '#6a5240', '#1d140e', '#2e2219', '#070402', '#ffd48c'],
      fog: { color: '#22160e', near: 37, far: 72 },
    },
    tree: { primary: '#ffd27a', accent: '#ff9a4a', needles: 'spruce', particles: 8000, topper: 'heart' },
    decor: { boxColors: ['#8a2a1c', '#d9b36a'], bellColor: '#f0c060', garland: 'warm' },
    weather: { snow: 0.3 },
    effects: { bloom: 0.45 },
  },

  // Deep space: a tree woven from swirling light strands over a blue-and-gold galaxy disc,
  // with an orbit-ringed star on top. The renderer switches to its galaxy tree for this theme.
  'galaxy-dream': {
    sky: { type: 'starfield', colors: ['#070b18', '#010207', '#141c3a', '#2a3a6a', '#1c1640', '#e8eeff'], starDensity: 1 },
    terrain: {
      type: 'none',
      palette: ['#05070f', '#05070f', '#04060d', '#151b2c', '#05070f', '#04060c', '#010204', '#ffd48c'],
      fog: { color: '#03050b', near: 40, far: 90 },
    },
    tree: { primary: '#eef2ff', accent: '#ffd27a', needles: 'frost', particles: 9000, topper: 'star' },
    decor: { boxColors: ['#2c4377', '#dfe6f0'], bellColor: '#c8d6e8', garland: 'ice' },
    weather: { snow: 0.2 },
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
