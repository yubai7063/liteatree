import { randomUUID } from 'node:crypto'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { requireUser, type AdminEnv } from './auth'
import type { Queryable } from './db'
import type { Deps } from './deps'
import { fail, sendFile } from './http'
import { QUOTA_BYTES } from './site'
import { refreshReferenced } from './sites'

// ARCHITECTURE §6. Photos arrive already resized to JPEG by the browser (Safari cannot encode WebP); the server checks bytes, never pixels.
const MB = 1024 ** 2
const LIMITS = { thumb: 1 * MB, large: 8 * MB, audio: 20 * MB }

export type MediaSize = 'thumb' | 'large' | 'audio'
type Paths = Partial<Record<MediaSize, string>>

const isJpeg = (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
/** mp3: an ID3 tag or an MPEG audio frame sync. m4a: an ISO media `ftyp` box with an audio brand. */
function audioType(b: Uint8Array): 'mp3' | 'm4a' | null {
  if (ascii(b, 0, 3) === 'ID3' || (b[0] === 0xff && (b[1]! & 0xe0) === 0xe0)) return 'mp3'
  if (ascii(b, 4, 8) === 'ftyp' && ['M4A ', 'M4B ', 'mp42', 'mp41', 'isom', 'iso2', 'dash'].includes(ascii(b, 8, 12)))
    return 'm4a'
  return null
}
const ascii = (b: Uint8Array, start: number, end: number) => String.fromCharCode(...b.subarray(start, end))

export function mediaRoutes(deps: Deps) {
  const app = new Hono<AdminEnv>()
  const { db, env } = deps
  const tooLarge = { onError: () => fail(413, 'file_too_large') }

  app.post('/api/media/photo', requireUser(deps), bodyLimit({ maxSize: LIMITS.thumb + LIMITS.large + MB, ...tooLarge }),
    async c => {
      const form = await formFiles(c, ['thumb', 'large'])
      const thumb = form.thumb!, large = form.large!
      if (!isJpeg(thumb) || !isJpeg(large)) return fail(415, 'unsupported_type')
      if (thumb.length > LIMITS.thumb || large.length > LIMITS.large) return fail(413, 'file_too_large')
      return c.json(await store(c.get('userId'), 'photo', { thumb: ['jpg', thumb], large: ['jpg', large] }))
    })

  app.post('/api/media/audio', requireUser(deps), bodyLimit({ maxSize: LIMITS.audio + MB, ...tooLarge }), async c => {
    const file = (await formFiles(c, ['file'])).file!
    const type = audioType(file)
    if (!type) return fail(415, 'unsupported_type')
    if (file.length > LIMITS.audio) return fail(413, 'file_too_large')
    return c.json(await store(c.get('userId'), 'audio', { audio: [type, file] }))
  })

  app.delete('/api/media/:id', requireUser(deps), async c => {
    const userId = c.get('userId')
    const id = c.req.param('id')
    const paths = await db.tx(async q => {
      const [asset] = await q.query<{ paths: Paths }>(
        'SELECT paths FROM assets WHERE id::text = $1 AND user_id = $2 FOR UPDATE', [id, userId])
      if (!asset) return fail(404, 'not_found')
      if ((await refreshReferenced(q, userId)).has(id)) return fail(409, 'asset_in_use')
      await q.query('DELETE FROM assets WHERE id = $1', [id])
      return asset.paths
    })
    await removeFiles(env.mediaDir, paths)
    return c.json({ ok: true })
  })

  // Console and preview: the owner can see their own files, published or not (§16.3).
  app.get('/media/:id/:size', requireUser(deps), async c => {
    const asset = await findAsset(db, c.req.param('id'), c.get('userId'))
    return serveAsset(c, env.mediaDir, asset, c.req.param('size'), 'private, no-cache')
  })

  /** Writes the files, then the row, under a per-user lock so parallel uploads can't overrun the quota. */
  async function store(userId: string, kind: 'photo' | 'audio', files: Partial<Record<MediaSize, [string, Uint8Array]>>) {
    const id = randomUUID()
    const bytes = Object.values(files).reduce((sum, [, data]) => sum + data.length, 0)
    const dir = join('u', userId)
    const paths: Paths = {}
    for (const [size, [ext]] of Object.entries(files)) paths[size as MediaSize] = join(dir, `${id}.${size}.${ext}`)
    await db.tx(async q => {
      await q.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [userId])
      const [{ used }] = (await q.query<{ used: number }>(
        'SELECT coalesce(sum(bytes), 0)::bigint AS used FROM assets WHERE user_id = $1', [userId])) as [{ used: number }]
      if (used + bytes > QUOTA_BYTES) return fail(413, 'quota_exceeded', { used, limit: QUOTA_BYTES })
      await mkdir(join(env.mediaDir, dir), { recursive: true })
      try {
        for (const [size, [, data]] of Object.entries(files)) await writeFile(join(env.mediaDir, paths[size as MediaSize]!), data)
        await q.query('INSERT INTO assets (id, user_id, kind, bytes, paths) VALUES ($1, $2, $3, $4, $5)',
          [id, userId, kind, bytes, JSON.stringify(paths)])
      } catch (error) {
        await removeFiles(env.mediaDir, paths)
        throw error
      }
    })
    return { assetId: id, bytes }
  }

  return app
}

async function formFiles<K extends string>(c: Context, names: K[]): Promise<Record<K, Uint8Array>> {
  const body = await c.req.parseBody().catch(() => fail(400, 'bad_request'))
  const out = {} as Record<K, Uint8Array>
  for (const name of names) {
    const file = body[name]
    if (!(file instanceof File)) return fail(400, 'bad_request', { missing: name })
    out[name] = new Uint8Array(await file.arrayBuffer())
  }
  return out
}

export async function findAsset(q: Queryable, id: string, userId: string) {
  const [asset] = await q.query<{ kind: string; paths: Paths }>(
    'SELECT kind, paths FROM assets WHERE id::text = $1 AND user_id = $2', [id, userId])
  return asset ?? null
}

export async function serveAsset(
  c: Context, mediaDir: string, asset: { paths: Paths } | null, size: string, cacheControl: string,
) {
  const path = asset?.paths[size as MediaSize]
  if (!path) return fail(404, 'not_found')
  return (await sendFile(c, join(mediaDir, path), { 'cache-control': cacheControl })) ?? fail(404, 'not_found')
}

const removeFiles = (mediaDir: string, paths: Paths) =>
  Promise.all(Object.values(paths).map(path => rm(join(mediaDir, path!), { force: true })))

/** Hourly job (§6): drop assets nothing references after 24 hours, and expired sessions. */
export async function cleanup(deps: Pick<Deps, 'db' | 'env' | 'now'>) {
  // created_at is set by the database, so compare against the database clock.
  const stale = `NOT referenced AND created_at < now() - interval '24 hours'`
  // Recompute first: a draft saved by another path (or a crash mid-save) mustn't cost a user their photos.
  const users = await deps.db.query<{ user_id: string }>(`SELECT DISTINCT user_id FROM assets WHERE ${stale}`)
  for (const { user_id } of users) await refreshReferenced(deps.db, user_id)
  const orphans = await deps.db.query<{ paths: Paths }>(`DELETE FROM assets WHERE ${stale} RETURNING paths`)
  for (const { paths } of orphans) await removeFiles(deps.env.mediaDir, paths)
  await deps.db.query('DELETE FROM sessions WHERE expires_at < $1', [deps.now()])
  return { orphans: orphans.length }
}
