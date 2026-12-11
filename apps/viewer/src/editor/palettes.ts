import { DEFAULT_CONFIG, mergeDeep, THEME_PRESETS, type ThemeId, type TreeConfig } from '@tree/config'

// Curated swatches for the console (console.html). The theme's own colours always come first, so whatever a theme
// ships with can be picked again after trying something else.

export interface Swatch<T> { label: string; value: T; css: string }

export const presetOf = (theme: ThemeId): TreeConfig => mergeDeep(DEFAULT_CONFIG, THEME_PRESETS[theme])

/** Three-colour roles per sky layer: aurora low/high/violet, milky way haze/core/dust, horizon glow low/band/upper tint. */
type SkyTriple = [string, string, string]
export type SkyLayer = 'aurora' | 'milkyWay' | 'glow'
const SKY_LAYER_SWATCHES: Record<SkyLayer, Swatch<SkyTriple>[]> = {
  aurora: [
    { label: '青绿', value: ['#03734f', '#13e69c', '#61189e'], css: '#1fb58f' },
    { label: '翠绿', value: ['#0a5a1f', '#4dff7a', '#1a5a8a'], css: '#3ad466' },
    { label: '青', value: ['#04606a', '#3ff0e0', '#2a3a9e'], css: '#2fc8c8' },
    { label: '蓝', value: ['#0b4f9a', '#4fb4ff', '#2a1f8a'], css: '#2f7fd6' },
    { label: '紫', value: ['#4b1f8a', '#b07cf0', '#1f6f8a'], css: '#8a5ad0' },
    { label: '粉', value: ['#7a2a5a', '#ffa0d0', '#4a2a8a'], css: '#f08ac0' },
    { label: '玫红', value: ['#8a1f4f', '#ff6fa8', '#5a2a9e'], css: '#d9577e' },
    { label: '绯红', value: ['#6a0f1f', '#ff5a5a', '#4a1a6a'], css: '#e04a5a' },
    { label: '金', value: ['#7a4a0a', '#ffd060', '#8a2a4a'], css: '#e8b040' },
  ],
  milkyWay: [
    { label: '冷蓝', value: ['#1b2c55', '#3a5a9a', '#3b2a70'], css: '#3a5a9a' },
    { label: '紫雾', value: ['#2c1f55', '#6a4a9a', '#2a3a70'], css: '#6a4a9a' },
    { label: '青雾', value: ['#14404a', '#3a8a8a', '#2a3a60'], css: '#3a8a8a' },
    { label: '绿雾', value: ['#14402a', '#4a9a6a', '#2a3a5a'], css: '#4a9a6a' },
    { label: '玫瑰雾', value: ['#3a1f3a', '#9a5a7a', '#2a2a60'], css: '#9a5a7a' },
    { label: '金雾', value: ['#3a2c14', '#a08050', '#3a2a50'], css: '#a08050' },
    { label: '暖白', value: ['#3a3030', '#9a8a78', '#4a3a5a'], css: '#9a8a78' },
    { label: '银灰', value: ['#2a2e3a', '#8a90a0', '#3a3a5a'], css: '#8a90a0' },
  ],
  glow: [
    { label: '暮橙', value: ['#b8604a', '#e08a5c', '#6a3a7a'], css: '#e08a5c' },
    { label: '烛金', value: ['#8a4a1a', '#c7782e', '#5a2a1a'], css: '#c7782e' },
    { label: '晚霞红', value: ['#a03030', '#e05a4a', '#5a2a5a'], css: '#e05a4a' },
    { label: '玫瑰', value: ['#a0405a', '#e07090', '#5a2a6a'], css: '#e07090' },
    { label: '薰紫', value: ['#6a3a9a', '#a070d0', '#3a2a6a'], css: '#a070d0' },
    { label: '海蓝', value: ['#2a5a7a', '#5a9ac0', '#3a2a6a'], css: '#5a9ac0' },
    { label: '青碧', value: ['#1a6a6a', '#4ab8a8', '#2a3a6a'], css: '#4ab8a8' },
    { label: '冷月白', value: ['#5a6a8a', '#b8c4dc', '#3a3a6a'], css: '#b8c4dc' },
  ],
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
/** The theme's own colour first, and the stored value too when it is in neither, so it still shows as selected. */
function withThemeFirst<T>(list: Swatch<T>[], themed: T | null, css: (v: T) => string, current?: T): Swatch<T>[] {
  let out = list
  if (themed !== null && !out.some(s => same(s.value, themed))) out = [{ label: '主题原色', value: themed, css: css(themed) }, ...out]
  if (current !== undefined && !out.some(s => same(s.value, current))) out = [{ label: '当前颜色', value: current, css: css(current) }, ...out]
  return out
}
const solid = (entries: [string, string][]): Swatch<string>[] => entries.map(([label, value]) => ({ label, value, css: value }))

export const skyLayerColors = (config: TreeConfig, layer: SkyLayer) =>
  withThemeFirst(SKY_LAYER_SWATCHES[layer], presetOf(config.theme).sky[layer].colors, v => v[1], config.sky[layer].colors)

export const starColors = (config: TreeConfig) => withThemeFirst(solid([
  ['冰蓝', '#94c2ff'], ['雪白', '#e6eeff'], ['暖白', '#ffe2b0'], ['淡金', '#ffcf7a'],
  ['淡青', '#a8f0f0'], ['淡绿', '#c4f5b0'], ['淡紫', '#d0b8ff'], ['淡粉', '#ffc4dc'],
]), presetOf(config.theme).sky.stars.color, v => v, config.sky.stars.color)

// Primary: soft, light tints that carry most of the stardust. Accent: saturated hues that read against them.
export const primaries = (config: TreeConfig) => withThemeFirst(solid([
  ['暖金', '#ffd98a'], ['雪白', '#fff2d5'], ['蜜橙', '#ffb066'], ['莓红', '#ff9295'], ['樱粉', '#ffb3d1'],
  ['薰衣草', '#c8b6ff'], ['冰蓝', '#9fd4ff'], ['薄荷', '#9af0d0'], ['柠黄', '#f3f08a'],
]), presetOf(config.theme).tree.primary, v => v, config.tree.primary)

export const accents = (config: TreeConfig) => withThemeFirst(solid([
  ['红', '#ff5964'], ['橙', '#ff8a3d'], ['金', '#ffc247'], ['翠绿', '#4fe08a'], ['薄荷', '#83ead7'],
  ['天蓝', '#4fb4ff'], ['宝蓝', '#6a7dff'], ['紫', '#b39af0'], ['玫粉', '#ff5fa8'],
]), presetOf(config.theme).tree.accent, v => v, config.tree.accent)

export const bellColors = (config: TreeConfig) => withThemeFirst(solid([
  ['金', '#f2c14e'], ['香槟', '#e8d0a0'], ['银', '#d8dde6'], ['玫瑰金', '#e8a090'], ['红', '#c8283c'],
  ['翠绿', '#2a9a5a'], ['宝蓝', '#2a5ac8'], ['紫', '#8a5ac8'],
]), presetOf(config.theme).decor.bellColor, v => v, config.decor.bellColor)

const pair = ([a, b]: [string, string]) => `linear-gradient(135deg,${a} 50%,${b} 50%)`
const pairs = (entries: [string, [string, string]][]): Swatch<[string, string]>[] =>
  entries.map(([label, value]) => ({ label, value, css: pair(value) }))
export const boxColors = (config: TreeConfig) => withThemeFirst<[string, string]>(pairs([
  ['红绿', ['#a02a41', '#2d7561']], ['红白', ['#b8283c', '#f0ebe0']], ['蓝白', ['#1f3b73', '#e8e2d0']],
  ['银蓝', ['#c8d0dc', '#2a4a8a']], ['金酒红', ['#d9a441', '#5a2a3c']], ['墨绿金', ['#1f4a3a', '#d9a441']],
  ['紫金', ['#5a3a8a', '#e0b860']], ['粉白', ['#e88aa8', '#f4eee4']], ['青橙', ['#2a8a8a', '#e88a3a']],
]), presetOf(config.theme).decor.boxColors, pair, config.decor.boxColors)

export { same }
