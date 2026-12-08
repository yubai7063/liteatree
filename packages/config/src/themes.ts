import type { ThemeId, TreeConfigPatch } from './schema'

// Theme presets sit between defaults and user overrides.
// aurora-peaks is the upstream look, so it is identical to the defaults.
// The other three are designed in P1; until then they fall back to defaults.
export const THEME_PRESETS: Record<ThemeId, TreeConfigPatch> = {
  'aurora-peaks': {},
  'starry-night': {},
  'twilight-town': {},
  'golden-candle': {},
}

export const THEME_LABELS: Record<ThemeId, string> = {
  'aurora-peaks': '极光雪山',
  'starry-night': '星空静夜',
  'twilight-town': '暮色小镇',
  'golden-candle': '暖金烛光',
}
