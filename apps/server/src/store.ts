import { randomBytes, randomUUID } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { resolveConfig, safeResolveConfig, TreeConfigSchema, type TreeConfig } from '@tree/config'
import { sha256 } from './crypto'

export const MAX_PHOTOS = 50
export const MAX_PRESETS = 50
export const MAX_PRESET_NAME = 40
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type MediaSize = 'thumb' | 'large' | 'audio'
export type AccessRole = 'admin' | 'guest'

export interface ConfigPreset {
  id: string
  name: string
  config: TreeConfig
  createdAt: string
  updatedAt: string
}

export interface SiteAccess {
  /** Full access: can view tree, open decoration drawer, edit config, and manage media. */
  adminPassword: string
  /** Guest access: can view tree and upload photos, cannot open decoration drawer or edit other settings. */
  guestPassword: string
  /** True when at least one password is configured. */
  locked: boolean
  /** Combined hash prefix; changing either password in site.json invalidates existing cookies. */
  version: string
}

export class LocalStore {
  readonly mediaDir: string
  readonly configPath: string
  readonly presetsPath: string
  readonly sitePath: string
  readonly secretPath: string
  private writeQueue: Promise<unknown> = Promise.resolve()
  private lastAccess: SiteAccess = { adminPassword: '', guestPassword: '', locked: false, version: '' }

  constructor(readonly dataDir: string) {
    this.mediaDir = join(dataDir, 'media')
    this.configPath = join(dataDir, 'config.json')
    this.presetsPath = join(dataDir, 'presets.json')
    this.sitePath = join(dataDir, 'site.json')
    this.secretPath = join(dataDir, '.secret')
  }

  /** Ensures directories and default config/site/secret files exist on disk. */
  async init(envSecret?: string): Promise<string> {
    await mkdir(this.mediaDir, { recursive: true })

    if (!(await exists(this.sitePath))) {
      await writeFile(
        this.sitePath,
        JSON.stringify({ adminPassword: '', guestPassword: '' }, null, 2) + '\n',
        'utf8',
      )
    }

    if (!(await exists(this.configPath))) {
      const initial = resolveConfig({})
      await atomicWrite(this.configPath, JSON.stringify(initial, null, 2) + '\n')
    }

    if (envSecret) return envSecret

    const existing = await readFile(this.secretPath, 'utf8').then(s => s.trim()).catch(() => '')
    if (existing.length >= 32) return existing

    const generated = randomBytes(32).toString('hex')
    await atomicWrite(this.secretPath, generated + '\n')
    return generated
  }

  /** Reads site.json on demand so editing passwords takes effect immediately without restart. */
  async readAccess(): Promise<SiteAccess> {
    try {
      const raw = await readFile(this.sitePath, 'utf8')
      const parsed = JSON.parse(raw) as { adminPassword?: unknown; guestPassword?: unknown; password?: unknown }
      const adminPassword = typeof parsed?.adminPassword === 'string'
        ? parsed.adminPassword.trim()
        : typeof parsed?.password === 'string'
          ? parsed.password.trim()
          : ''
      const guestPassword = typeof parsed?.guestPassword === 'string' ? parsed.guestPassword.trim() : ''
      const locked = Boolean(adminPassword || guestPassword)
      const version = locked ? sha256(`${adminPassword}\0${guestPassword}`).slice(0, 16) : ''
      this.lastAccess = { adminPassword, guestPassword, locked, version }
      return this.lastAccess
    } catch (error) {
      console.error('Failed to read site.json, keeping previous password state:', error)
      return this.lastAccess
    }
  }

  async readConfig(): Promise<TreeConfig> {
    try {
      const raw = await readFile(this.configPath, 'utf8')
      const { config } = safeResolveConfig(JSON.parse(raw))
      return config
    } catch {
      return resolveConfig({})
    }
  }

  /** Serialized, atomic write of a validated TreeConfig. */
  writeConfig(input: unknown): Promise<TreeConfig> {
    const next = TreeConfigSchema.parse(resolveConfig(input))
    if (next.gallery.photos.length > MAX_PHOTOS) {
      throw new Error(`photo_limit_exceeded:${MAX_PHOTOS}`)
    }
    const task = this.writeQueue.then(async () => {
      await atomicWrite(this.configPath, JSON.stringify(next, null, 2) + '\n')
      return next
    })
    this.writeQueue = task.catch(() => {})
    return task
  }

  /** Appends one uploaded photo to gallery.photos under the same write queue (used by guest photo uploads). */
  appendPhoto(assetId: string, caption = ''): Promise<TreeConfig> {
    const cleanCaption = caption.slice(0, 60)
    const task = this.writeQueue.then(async () => {
      const current = await this.readConfig()
      if (current.gallery.photos.length >= MAX_PHOTOS) {
        throw new Error(`photo_limit_exceeded:${MAX_PHOTOS}`)
      }
      if (current.gallery.photos.some(p => p.assetId === assetId)) {
        return current
      }
      const next = TreeConfigSchema.parse({
        ...current,
        gallery: {
          photos: [...current.gallery.photos, { assetId, caption: cleanCaption }],
        },
      })
      await atomicWrite(this.configPath, JSON.stringify(next, null, 2) + '\n')
      return next
    })
    this.writeQueue = task.catch(() => {})
    return task
  }

  /** Reads saved configuration presets from presets.json, newest first. */
  async readPresets(): Promise<ConfigPreset[]> {
    try {
      const raw = await readFile(this.presetsPath, 'utf8')
      const parsed = JSON.parse(raw)
      if (!Array.isArray(parsed)) return []
      const items: ConfigPreset[] = []
      for (const item of parsed) {
        if (!item || typeof item !== 'object') continue
        const id = typeof item.id === 'string' ? item.id : ''
        const name = typeof item.name === 'string' ? item.name.trim() : ''
        if (!UUID_RE.test(id) || !name) continue
        const createdAt = typeof item.createdAt === 'string' ? item.createdAt : new Date(0).toISOString()
        const updatedAt = typeof item.updatedAt === 'string' ? item.updatedAt : createdAt
        const { config } = safeResolveConfig(item.config)
        items.push({ id, name: name.slice(0, MAX_PRESET_NAME), config, createdAt, updatedAt })
      }
      return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    } catch {
      return []
    }
  }

  /** Saves a named configuration preset (either the provided config or the current config on disk). */
  savePreset(name: string, input?: unknown, now = new Date()): Promise<{ preset: ConfigPreset; presets: ConfigPreset[] }> {
    const cleanName = name.trim()
    if (!cleanName || cleanName.length > MAX_PRESET_NAME) {
      throw new Error('invalid_preset_name')
    }
    const provided = input !== undefined ? TreeConfigSchema.parse(resolveConfig(input)) : null
    if (provided && provided.gallery.photos.length > MAX_PHOTOS) {
      throw new Error(`photo_limit_exceeded:${MAX_PHOTOS}`)
    }
    const task = this.writeQueue.then(async () => {
      const existing = await this.readPresets()
      if (existing.length >= MAX_PRESETS) {
        throw new Error(`preset_limit_exceeded:${MAX_PRESETS}`)
      }
      const config = provided ?? (await this.readConfig())
      const stamp = now.toISOString()
      const preset: ConfigPreset = {
        id: randomUUID(),
        name: cleanName,
        config,
        createdAt: stamp,
        updatedAt: stamp,
      }
      const presets = [preset, ...existing]
      await atomicWrite(this.presetsPath, JSON.stringify(presets, null, 2) + '\n')
      return { preset, presets }
    })
    this.writeQueue = task.catch(() => {})
    return task
  }

  /** Deletes a saved preset by id. Returns updated list or null if not found. */
  deletePreset(id: string): Promise<ConfigPreset[] | null> {
    if (!UUID_RE.test(id)) return Promise.resolve(null)
    const task = this.writeQueue.then(async () => {
      const existing = await this.readPresets()
      const next = existing.filter(item => item.id !== id)
      if (next.length === existing.length) return null
      await atomicWrite(this.presetsPath, JSON.stringify(next, null, 2) + '\n')
      return next
    })
    this.writeQueue = task.catch(() => {})
    return task
  }

  /** Applies a saved preset as the active config.json. Returns null if not found. */
  applyPreset(id: string): Promise<{ preset: ConfigPreset; config: TreeConfig } | null> {
    if (!UUID_RE.test(id)) return Promise.resolve(null)
    const task = this.writeQueue.then(async () => {
      const existing = await this.readPresets()
      const preset = existing.find(item => item.id === id)
      if (!preset) return null
      const next = TreeConfigSchema.parse(resolveConfig(preset.config))
      if (next.gallery.photos.length > MAX_PHOTOS) {
        throw new Error(`photo_limit_exceeded:${MAX_PHOTOS}`)
      }
      await atomicWrite(this.configPath, JSON.stringify(next, null, 2) + '\n')
      return { preset, config: next }
    })
    this.writeQueue = task.catch(() => {})
    return task
  }

  async savePhoto(files: { thumb: [string, Uint8Array]; large: [string, Uint8Array] }): Promise<{ assetId: string; bytes: number }> {
    const id = randomUUID()
    const thumbPath = join(this.mediaDir, `${id}.thumb.${files.thumb[0]}`)
    const largePath = join(this.mediaDir, `${id}.large.${files.large[0]}`)
    try {
      await writeFile(thumbPath, files.thumb[1])
      await writeFile(largePath, files.large[1])
    } catch (error) {
      await Promise.all([rm(thumbPath, { force: true }), rm(largePath, { force: true })])
      throw error
    }
    return { assetId: id, bytes: files.thumb[1].length + files.large[1].length }
  }

  async saveAudio(ext: string, data: Uint8Array): Promise<{ assetId: string; bytes: number }> {
    const id = randomUUID()
    const path = join(this.mediaDir, `${id}.audio.${ext}`)
    await writeFile(path, data)
    return { assetId: id, bytes: data.length }
  }

  async findMedia(id: string, size: MediaSize): Promise<string | null> {
    if (!UUID_RE.test(id)) return null
    const exts = size === 'audio' ? ['mp3', 'm4a'] : ['webp', 'jpg']
    for (const ext of exts) {
      const candidate = join(this.mediaDir, `${id}.${size}.${ext}`)
      if (await exists(candidate)) return candidate
    }
    return null
  }

  async deleteMedia(id: string): Promise<boolean> {
    if (!UUID_RE.test(id)) return false
    const prefix = `${id}.`
    const names = await readdir(this.mediaDir).catch(() => [])
    const matched = names.filter(name => name.startsWith(prefix))
    if (!matched.length) return false
    await Promise.all(matched.map(name => rm(join(this.mediaDir, name), { force: true })))
    return true
  }
}

async function exists(path: string): Promise<boolean> {
  return stat(path).then(s => s.isFile()).catch(() => false)
}

async function atomicWrite(path: string, content: string): Promise<void> {
  const tmp = `${path}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`
  await writeFile(tmp, content, 'utf8')
  await rename(tmp, path)
}
