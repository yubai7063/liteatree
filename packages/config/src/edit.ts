import { DEFAULT_CONFIG } from './defaults'
import { mergeDeep } from './resolve'
import { THEME_PRESETS } from './themes'
import type { ThemeId, TreeConfig } from './schema'

/**
 * Switching theme resets scene and colours to the preset but keeps what the user wrote and uploaded
 * (ARCHITECTURE §8). The server stores the resolved config, so the console sends the preset values itself.
 */
export function applyTheme(config: TreeConfig, theme: ThemeId): TreeConfig {
  const base = mergeDeep(DEFAULT_CONFIG, THEME_PRESETS[theme])
  return { ...base, theme, text: config.text, gallery: config.gallery, audio: config.audio }
}

/**
 * Leaf paths where two configs differ, for 「有 N 处修改未发布」. Arrays count as one field each
 * (a reordered album is one change), except the album and playlist, where every photo or track counts.
 */
export function changedFields(a: TreeConfig, b: TreeConfig | null): string[] {
  if (!b) return []
  const out: string[] = []
  const walk = (x: unknown, y: unknown, path: string) => {
    if (path === 'gallery.photos' || path === 'audio.tracks') {
      const xs = x as { assetId: string }[], ys = y as { assetId: string }[]
      const n = Math.max(xs.length, ys.length)
      for (let i = 0; i < n; i++) if (JSON.stringify(xs[i]) !== JSON.stringify(ys[i])) out.push(`${path}.${i}`)
      return
    }
    if (x && y && typeof x === 'object' && typeof y === 'object' && !Array.isArray(x) && !Array.isArray(y)) {
      const keys = new Set([...Object.keys(x), ...Object.keys(y)])
      for (const key of keys) walk((x as any)[key], (y as any)[key], path ? `${path}.${key}` : key)
      return
    }
    if (JSON.stringify(x) !== JSON.stringify(y)) out.push(path)
  }
  walk(a, b, '')
  return out
}
