import { randomUUID } from 'node:crypto'
import { Hono } from 'hono'
import { hash } from '@node-rs/argon2'
import { ZodError } from 'zod'
import { configTexts, findSensitive, resolveConfig, type TreeConfig } from '@tree/config'
import { requireUser, type AdminEnv } from './auth'
import { logEvent, type Deps } from './deps'
import { fail, hostPort, readJson } from './http'
import { readSettings } from './settings'
import { assetIdsOf, refreshReferenced } from './sites'

export const QUOTA_BYTES = 1024 ** 3

/** Stored configs predating a field get its default; anything that no longer validates goes out as stored. */
function filled(config: TreeConfig): TreeConfig {
  try { return resolveConfig(config) } catch { return config }
}

interface SiteRow {
  id: string
  subdomain: string
  status: string
  draft_config: TreeConfig
  revision: number
  published: TreeConfig | null
  published_at: Date | null
  password_hash: string | null
  stats_enabled: boolean
  view_count: number
}

export function siteRoutes(deps: Deps) {
  const app = new Hono<AdminEnv>()
  const { db } = deps
  app.use('/api/site/*', requireUser(deps))
  app.use('/api/site', requireUser(deps))

  app.get('/api/site', async c => {
    const userId = c.get('userId')
    const [site] = await db.query<SiteRow>(
      `SELECT s.id, s.subdomain, s.status, s.draft_config, s.revision, v.config AS published, v.created_at AS published_at,
              s.password_hash, s.stats_enabled, s.view_count
         FROM sites s LEFT JOIN site_versions v ON v.id = s.published_version_id
        WHERE s.user_id = $1`,
      [userId],
    )
    if (!site) return fail(404, 'not_found')
    const usage = await db.query<{ kind: 'photo' | 'audio'; bytes: number }>(
      'SELECT kind, sum(bytes)::bigint AS bytes FROM assets WHERE user_id = $1 GROUP BY kind', [userId])
    const photos = usage.find(u => u.kind === 'photo')?.bytes ?? 0
    const audio = usage.find(u => u.kind === 'audio')?.bytes ?? 0
    return c.json({
      subdomain: site.subdomain,
      url: `${deps.env.https ? 'https' : 'http'}://${site.subdomain}.${deps.env.domain}${hostPort(c)}`,
      status: site.status,
      draft: filled(site.draft_config),
      published: site.published && filled(site.published),
      publishedAt: site.published_at,
      revision: site.revision,
      hasPassword: site.password_hash !== null,
      statsEnabled: site.stats_enabled,
      viewCount: site.view_count,
      storage: { used: photos + audio, limit: QUOTA_BYTES, photos, audio },
    })
  })

  app.put('/api/site/draft', async c => {
    const userId = c.get('userId')
    const body = await readJson(c)
    if (typeof body.revision !== 'number') return fail(400, 'bad_request')
    let config: TreeConfig
    try {
      config = resolveConfig(body.config)
    } catch (error) {
      if (error instanceof ZodError) return fail(400, 'invalid_config', { issues: error.issues })
      throw error
    }
    await checkAssets(userId, config)
    const revision = await db.tx(async q => {
      const [row] = await q.query<{ revision: number }>(
        `UPDATE sites SET draft_config = $3, revision = revision + 1, updated_at = now()
          WHERE user_id = $1 AND revision = $2 RETURNING revision`,
        [userId, body.revision, JSON.stringify(config)],
      )
      if (!row) {
        const [current] = await q.query<{ revision: number }>('SELECT revision FROM sites WHERE user_id = $1', [userId])
        return fail(409, 'draft_conflict', { revision: current?.revision })
      }
      await refreshReferenced(q, userId)
      return row.revision
    })
    return c.json({ revision, config })
  })

  app.post('/api/site/publish', async c => {
    const userId = c.get('userId')
    const body = await readJson(c).catch(() => ({} as Record<string, any>))
    const { sensitiveWords } = await readSettings(db)
    const result = await db.tx(async q => {
      const [site] = await q.query<{ id: string; subdomain: string; draft_config: TreeConfig; revision: number }>(
        'SELECT id, subdomain, draft_config, revision FROM sites WHERE user_id = $1 FOR UPDATE', [userId])
      if (!site) return fail(404, 'not_found')
      if (typeof body.revision === 'number' && body.revision !== site.revision)
        return fail(409, 'draft_conflict', { revision: site.revision })
      const hits = configTexts(site.draft_config)
        .map(([field, text]) => ({ field, words: findSensitive(text, sensitiveWords) }))
        .filter(hit => hit.words.length)
      if (hits.length) return { blocked: hits, site }
      const versionId = randomUUID()
      const [version] = await q.query<{ created_at: Date }>(
        'INSERT INTO site_versions (id, site_id, config) VALUES ($1, $2, $3) RETURNING created_at',
        [versionId, site.id, JSON.stringify(site.draft_config)],
      )
      await q.query('UPDATE sites SET published_version_id = $2, updated_at = now() WHERE id = $1', [site.id, versionId])
      await refreshReferenced(q, userId)
      await logEvent(q, 'publish', { userId, siteId: site.id, detail: { subdomain: site.subdomain } })
      return { blocked: null, site, publishedAt: version!.created_at }
    })
    if (result.blocked) {
      // The word list stays server-side; the console only learns which fields to fix.
      await logEvent(db, 'sensitive_block', {
        userId, siteId: result.site.id, detail: { subdomain: result.site.subdomain, hits: result.blocked },
      })
      return fail(422, 'sensitive_words', { fields: result.blocked.map(hit => hit.field) })
    }
    deps.cache.invalidate(result.site.subdomain)
    return c.json({ publishedAt: result.publishedAt })
  })

  app.put('/api/site/password', async c => {
    const userId = c.get('userId')
    const { password } = await readJson(c)
    if (password !== null && (typeof password !== 'string' || password.length < 4 || password.length > 32))
      return fail(400, 'invalid_password')
    const passwordHash = password === null ? null : await hash(password)
    const [site] = await db.query<{ subdomain: string }>(
      `UPDATE sites SET password_hash = $2, password_ver = password_ver + 1, updated_at = now()
        WHERE user_id = $1 RETURNING subdomain`,
      [userId, passwordHash],
    )
    if (!site) return fail(404, 'not_found')
    deps.cache.invalidate(site.subdomain)
    return c.json({ hasPassword: passwordHash !== null })
  })

  /** Every referenced asset must be the user's own and of the right kind. */
  async function checkAssets(userId: string, config: TreeConfig) {
    const ids = assetIdsOf(config)
    if (!ids.length) return
    const rows = await db.query<{ id: string; kind: string }>(
      'SELECT id::text AS id, kind FROM assets WHERE user_id = $1 AND id::text = ANY($2::text[])', [userId, ids])
    const kinds = new Map(rows.map(r => [r.id, r.kind]))
    const bad = [
      ...config.gallery.photos.filter(p => kinds.get(p.assetId) !== 'photo').map(p => p.assetId),
      ...config.audio.tracks.filter(t => t.assetId !== 'default' && kinds.get(t.assetId) !== 'audio').map(t => t.assetId),
    ]
    if (bad.length) return fail(400, 'unknown_asset', { assetIds: bad })
  }

  return app
}
