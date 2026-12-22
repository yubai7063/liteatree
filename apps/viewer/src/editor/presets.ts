import { safeResolveConfig, type TreeConfig } from '@tree/config'
import { api, ApiError } from '../api'

export const MAX_PRESETS = 50
export const MAX_PRESET_NAME = 40
const STORAGE_KEY = 'liteatree:presets:v1'

export interface ConfigPreset {
  id: string
  name: string
  config: TreeConfig
  createdAt: string
  updatedAt: string
}

function isDevOfflineError(err: unknown): boolean {
  if (!import.meta.env.DEV) return false
  if (!(err instanceof ApiError)) return true
  return err.status === 0 || err.status >= 500
}

function readLocalPresets(): ConfigPreset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const items: ConfigPreset[] = []
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue
      const id = typeof item.id === 'string' ? item.id : ''
      const name = typeof item.name === 'string' ? item.name.trim() : ''
      if (!id || !name) continue
      const createdAt = typeof item.createdAt === 'string' ? item.createdAt : new Date(0).toISOString()
      const updatedAt = typeof item.updatedAt === 'string' ? item.updatedAt : createdAt
      items.push({
        id,
        name: name.slice(0, MAX_PRESET_NAME),
        config: safeResolveConfig(item.config).config,
        createdAt,
        updatedAt,
      })
    }
    return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  } catch {
    return []
  }
}

function writeLocalPresets(presets: ConfigPreset[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(presets))
}

function normalizePreset(item: ConfigPreset): ConfigPreset {
  return {
    ...item,
    config: safeResolveConfig(item.config).config,
  }
}

export async function listPresets(): Promise<ConfigPreset[]> {
  try {
    const res = await api<{ presets: ConfigPreset[] }>('/api/presets')
    return (res.presets ?? []).map(normalizePreset)
  } catch (err) {
    if (isDevOfflineError(err)) return readLocalPresets()
    throw err
  }
}

export async function savePreset(
  name: string,
  config: TreeConfig,
): Promise<{ preset: ConfigPreset; presets: ConfigPreset[] }> {
  const cleanName = name.trim()
  if (!cleanName || cleanName.length > MAX_PRESET_NAME) {
    throw new ApiError(400, 'invalid_preset_name', { max: MAX_PRESET_NAME })
  }
  try {
    const res = await api<{ preset: ConfigPreset; presets: ConfigPreset[] }>('/api/presets', {
      method: 'POST',
      json: { name: cleanName, config },
    })
    return {
      preset: normalizePreset(res.preset),
      presets: (res.presets ?? []).map(normalizePreset),
    }
  } catch (err) {
    if (!isDevOfflineError(err)) throw err
    const existing = readLocalPresets()
    if (existing.length >= MAX_PRESETS) {
      throw new ApiError(400, 'preset_limit_exceeded', { max: MAX_PRESETS })
    }
    const stamp = new Date().toISOString()
    const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `preset-${Date.now()}-${Math.random().toString(16).slice(2)}`
    const preset: ConfigPreset = {
      id,
      name: cleanName,
      config: safeResolveConfig(config).config,
      createdAt: stamp,
      updatedAt: stamp,
    }
    const presets = [preset, ...existing]
    writeLocalPresets(presets)
    return { preset, presets }
  }
}

export async function applyPreset(preset: ConfigPreset): Promise<TreeConfig> {
  try {
    const res = await api<{ config: TreeConfig }>(`/api/presets/${encodeURIComponent(preset.id)}/apply`, {
      method: 'POST',
    })
    return safeResolveConfig(res.config).config
  } catch (err) {
    if (isDevOfflineError(err)) return safeResolveConfig(preset.config).config
    throw err
  }
}

export async function deletePreset(id: string): Promise<ConfigPreset[]> {
  try {
    const res = await api<{ presets: ConfigPreset[] }>(`/api/presets/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
    return (res.presets ?? []).map(normalizePreset)
  } catch (err) {
    if (!isDevOfflineError(err)) throw err
    const next = readLocalPresets().filter(item => item.id !== id)
    writeLocalPresets(next)
    return next
  }
}
