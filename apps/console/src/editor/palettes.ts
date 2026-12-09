import { DEFAULT_CONFIG, mergeDeep, THEME_PRESETS, type ThemeId, type TreeConfig } from '@tree/config'

// Curated swatches for the console (console.html). The theme's own colours always come first, so whatever a theme
// ships with can be picked again after trying something else.

export interface Swatch<T> { label: string; value: T; css: string }

export const presetOf = (theme: ThemeId): TreeConfig => mergeDeep(DEFAULT_CONFIG, THEME_PRESETS[theme])

/** sky.colors[2..4]: aurora low/high/violet, or the horizon glow and its tones for the other sky types. */
type SkyAccent = [string, string, string]
const SKY_ACCENTS: Record<TreeConfig['sky']['type'], Swatch<SkyAccent>[]> = {
  aurora: [
    { label: '青绿', value: ['#03734f', '#13e69c', '#61189e'], css: '#1fb58f' },
    { label: '紫', value: ['#4b1f8a', '#b07cf0', '#1f6f8a'], css: '#8a5ad0' },
    { label: '蓝', value: ['#0b4f9a', '#4fb4ff', '#2a1f8a'], css: '#2f7fd6' },
    { label: '玫红', value: ['#8a1f4f', '#ff6fa8', '#5a2a9e'], css: '#d9577e' },
  ],
  starfield: [
    { label: '冷蓝', value: ['#1b2c55', '#3a5a9a', '#3b2a70'], css: '#3a5a9a' },
    { label: '紫雾', value: ['#2c1f55', '#6a4a9a', '#2a3a70'], css: '#6a4a9a' },
    { label: '青雾', value: ['#14404a', '#3a8a8a', '#2a3a60'], css: '#3a8a8a' },
  ],
  gradient: [
    { label: '暮橙', value: ['#b8604a', '#e08a5c', '#6a3a7a'], css: '#e08a5c' },
    { label: '烛金', value: ['#8a4a1a', '#c7782e', '#5a2a1a'], css: '#c7782e' },
    { label: '玫瑰', value: ['#a0405a', '#e07090', '#5a2a6a'], css: '#e07090' },
    { label: '海蓝', value: ['#2a5a7a', '#5a9ac0', '#3a2a6a'], css: '#5a9ac0' },
  ],
}

export const SKY_ACCENT_LABEL: Record<TreeConfig['sky']['type'], string> = {
  aurora: '极光颜色', starfield: '银河颜色', gradient: '天边颜色',
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
function withThemeFirst<T>(list: Swatch<T>[], themed: T | null, css: (v: T) => string): Swatch<T>[] {
  if (themed === null || list.some(s => same(s.value, themed))) return list
  return [{ label: '主题原色', value: themed, css: css(themed) }, ...list]
}

export function skyAccents(config: TreeConfig): Swatch<SkyAccent>[] {
  const preset = presetOf(config.theme)
  const themed = preset.sky.type === config.sky.type ? (preset.sky.colors.slice(2, 5) as SkyAccent) : null
  return withThemeFirst(SKY_ACCENTS[config.sky.type], themed, v => v[1])
}

export const primaries = (config: TreeConfig) => withThemeFirst([
  { label: '暖金', value: '#ffd98a', css: '#ffd98a' },
  { label: '雪白', value: '#fff2d5', css: '#fff2d5' },
  { label: '莓红', value: '#ff9295', css: '#ff9295' },
], presetOf(config.theme).tree.primary, v => v)

export const accents = (config: TreeConfig) => withThemeFirst([
  { label: '红', value: '#ff5964', css: '#ff5964' },
  { label: '薄荷', value: '#83ead7', css: '#83ead7' },
  { label: '紫', value: '#b39af0', css: '#b39af0' },
], presetOf(config.theme).tree.accent, v => v)

const pair = ([a, b]: [string, string]) => `linear-gradient(135deg,${a} 50%,${b} 50%)`
export const boxColors = (config: TreeConfig) => withThemeFirst<[string, string]>([
  { label: '红绿', value: ['#a02a41', '#2d7561'], css: pair(['#a02a41', '#2d7561']) },
  { label: '蓝白', value: ['#1f3b73', '#e8e2d0'], css: pair(['#1f3b73', '#e8e2d0']) },
  { label: '金酒红', value: ['#d9a441', '#5a2a3c'], css: pair(['#d9a441', '#5a2a3c']) },
], presetOf(config.theme).decor.boxColors, pair)

export { same }
