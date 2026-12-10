import { DEFAULT_CONFIG } from './defaults'
import { THEME_PRESETS } from './themes'
import { upgradeConfig } from './sky'
import { upgradeColorMix } from './stardust'
import { THEMES, TreeConfigSchema, type ThemeId, type TreeConfig, type TreeConfigPatch } from './schema'

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Objects merge key by key; arrays and scalars replace. `undefined` is ignored. */
export function mergeDeep<T>(base: T, patch: unknown): T {
  if (!isPlainObject(base) || !isPlainObject(patch)) return (patch === undefined ? base : patch) as T
  const out: Record<string, unknown> = { ...base }
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue
    out[key] = key in base ? mergeDeep((base as Record<string, unknown>)[key], value) : value
  }
  return out as T
}

/**
 * defaults → theme preset → user overrides (ARCHITECTURE §8), then validated. Version 1 data is upgraded first.
 * Throws a ZodError if the merged result is invalid.
 */
export function resolveConfig(input: TreeConfigPatch | unknown = {}): TreeConfig {
  const overrides = upgradeColorMix(upgradeConfig(input))
  const requested = isPlainObject(overrides) ? overrides.theme : undefined
  const theme: ThemeId = THEMES.includes(requested as ThemeId) ? (requested as ThemeId) : DEFAULT_CONFIG.theme
  const merged = mergeDeep(mergeDeep(DEFAULT_CONFIG, THEME_PRESETS[theme]), overrides)
  return TreeConfigSchema.parse(merged)
}

/** Like resolveConfig, but returns the defaults for this theme instead of throwing. */
export function safeResolveConfig(overrides: unknown): { config: TreeConfig; ok: boolean } {
  try {
    return { config: resolveConfig(overrides), ok: true }
  } catch {
    return { config: resolveConfig({}), ok: false }
  }
}
