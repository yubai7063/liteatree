import { randomUUID } from 'node:crypto'
import { mkdir, readdir, stat, statfs } from 'node:fs/promises'
import { join } from 'node:path'
import { Hono, type Context, type MiddlewareHandler } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { verify as verifyPassword } from '@node-rs/argon2'
import * as OTPAuth from 'otpauth'
import { generateToken, randomId, sha256, sign, tokenHint, verify } from './crypto'
import type { Queryable } from './db'
import { logEvent, type Deps } from './deps'
import { clientIp, fail, hostPort, readJson } from './http'
import { activationOpen, readSettings } from './settings'
import { createTokens, MAX_BATCH, tokensCsv } from './tokens'

// Ops console API (ARCHITECTURE §4.5, §10.3, §16.3). Password, then TOTP, then a 12-hour session.

type OpsEnv = { Variables: { adminId: string; username: string } }

const PENDING_COOKIE = 'ops_pending'
const SESSION_COOKIE = 'ops'
const PENDING_MINUTES = 5
const SESSION_HOURS = 12
const PAGE = 50

interface PendingClaim { a: string; exp: number }

export const totpFor = (secret: string, label = 'ops') =>
  new OTPAuth.TOTP({ issuer: '点亮一棵树', label, secret: OTPAuth.Secret.fromBase32(secret), algorithm: 'SHA1', digits: 6, period: 30 })

/** ILIKE pattern that matches q literally anywhere. */
/** Time of the newest finished dump (deploy/backup.sh writes tree-*.dump atomically). */
export async function lastBackup(dir: string): Promise<string | null> {
  const names = (await readdir(dir).catch(() => [] as string[])).filter(n => /^tree-.+\.dump$/.test(n))
  const times = await Promise.all(names.map(n => stat(join(dir, n)).then(s => s.mtimeMs, () => 0)))
  const newest = Math.max(0, ...times)
  return newest ? new Date(newest).toISOString() : null
}

const contains = (q: string) => '%' + q.replace(/[\\%_]/g, ch => '\\' + ch) + '%'

const offsetOf = (c: Context) => {
  const n = Number(c.req.query('cursor') ?? 0)
  return Number.isInteger(n) && n >= 0 ? n : 0
}

export function opsRoutes(deps: Deps) {
  const app = new Hono<OpsEnv>()
  const { db, env } = deps

  const requireOps: MiddlewareHandler<OpsEnv> = async (c, next) => {
    const value = getCookie(c, SESSION_COOKIE)
    if (!value) return fail(401, 'unauthorized')
    const [row] = await db.query<{ admin_id: string; username: string }>(
      `SELECT s.admin_id, a.username FROM ops_sessions s JOIN ops_admins a ON a.id = s.admin_id
        WHERE s.id = $1 AND s.expires_at > $2`,
      [sha256(value), deps.now()],
    )
    if (!row) return fail(401, 'unauthorized')
    c.set('adminId', row.admin_id)
    c.set('username', row.username)
    await next()
  }
  const limited = (c: Context) => {
    if (!deps.limiters.ops.hit(clientIp(c, env.trustProxy))) fail(429, 'rate_limited')
  }

  app.post('/api/ops/login', async c => {
    limited(c)
    const { username, password } = await readJson(c)
    if (typeof username !== 'string' || typeof password !== 'string' || !username || !password || password.length > 200)
      return fail(401, 'bad_credentials')
    const [admin] = await db.query<{ id: string; password_hash: string }>(
      'SELECT id, password_hash FROM ops_admins WHERE username = $1', [username.trim()])
    const ok = admin && await verifyPassword(admin.password_hash, password).catch(() => false)
    if (!ok) return fail(401, 'bad_credentials')
    const claim: PendingClaim = { a: admin.id, exp: deps.now().getTime() + PENDING_MINUTES * 60_000 }
    setCookie(c, PENDING_COOKIE, sign(env.secret, claim), {
      httpOnly: true, secure: env.https, sameSite: 'Strict', path: '/', maxAge: PENDING_MINUTES * 60,
    })
    return c.json({ state: 'totp' })
  })

  app.post('/api/ops/totp', async c => {
    limited(c)
    const claim = verify<PendingClaim>(env.secret, getCookie(c, PENDING_COOKIE))
    if (!claim || claim.exp <= deps.now().getTime()) return fail(401, 'login_expired')
    const { code } = await readJson(c)
    if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return fail(401, 'bad_code')
    const [admin] = await db.query<{ id: string; username: string; totp_secret: string; totp_last_step: number }>(
      'SELECT id, username, totp_secret, totp_last_step FROM ops_admins WHERE id = $1', [claim.a])
    if (!admin) return fail(401, 'login_expired')
    const timestamp = deps.now().getTime()
    const delta = totpFor(admin.totp_secret).validate({ token: code, timestamp, window: 1 })
    const step = Math.floor(timestamp / 30_000) + (delta ?? 0)
    // A code works once: replaying the last accepted step (or an older one) fails.
    if (delta === null || step <= Number(admin.totp_last_step)) return fail(401, 'bad_code')
    const value = randomId()
    const expires = new Date(timestamp + SESSION_HOURS * 3_600_000)
    await db.tx(async q => {
      await q.query('UPDATE ops_admins SET totp_last_step = $2 WHERE id = $1', [admin.id, step])
      await q.query('INSERT INTO ops_sessions (id, admin_id, expires_at) VALUES ($1, $2, $3)', [sha256(value), admin.id, expires])
      await q.query('DELETE FROM ops_sessions WHERE expires_at < $1', [deps.now()])
    })
    deleteCookie(c, PENDING_COOKIE, { path: '/' })
    setCookie(c, SESSION_COOKIE, value, { httpOnly: true, secure: env.https, sameSite: 'Strict', path: '/', expires })
    return c.json({ username: admin.username })
  })

  app.post('/api/ops/logout', async c => {
    const value = getCookie(c, SESSION_COOKIE)
    if (value) await db.query('DELETE FROM ops_sessions WHERE id = $1', [sha256(value)])
    deleteCookie(c, SESSION_COOKIE, { path: '/' })
    return c.json({ ok: true })
  })

  app.use('/api/ops/*', requireOps)

  app.get('/api/ops/me', c => c.json({ username: c.get('username') }))

  app.get('/api/ops/overview', async c => {
    const now = deps.now()
    const counts = await db.query<{ status: string; n: number }>('SELECT status, count(*)::int AS n FROM tokens GROUP BY status')
    const count = (status: string) => counts.find(r => r.status === status)?.n ?? 0
    const [{ bytes }] = (await db.query<{ bytes: number }>('SELECT coalesce(sum(bytes), 0)::bigint AS bytes FROM assets')) as [{ bytes: number }]
    const [{ n: activatedToday }] = (await db.query<{ n: number }>(
      // events.at comes from the database clock; "today" is in UTC+8, where buyers and the operator live.
      `SELECT count(*)::int AS n FROM events
        WHERE kind = 'activate' AND at >= date_trunc('day', now() AT TIME ZONE 'Asia/Shanghai') AT TIME ZONE 'Asia/Shanghai'`)) as [{ n: number }]
    const events = await db.query<{ at: Date; kind: string; subdomain: string | null; order_no: string | null }>(
      `SELECT e.at, e.kind, coalesce(e.detail->>'subdomain', s.subdomain) AS subdomain, u.order_no
         FROM events e LEFT JOIN users u ON u.id = e.user_id LEFT JOIN sites s ON s.user_id = e.user_id
        ORDER BY e.id DESC LIMIT 20`)
    const settings = await readSettings(db)
    return c.json({
      tokens: { total: counts.reduce((sum, r) => sum + r.n, 0), unused: count('unused'), active: count('active'), revoked: count('revoked') },
      activatedToday,
      mediaBytes: bytes,
      disk: await diskUsage(env.mediaDir),
      // Null until the backup container has written its first dump; the console then says 「尚未配置」.
      lastBackup: await lastBackup(env.backupDir),
      activationOpen: activationOpen(settings, now),
      shutdownAt: settings.shutdownAt,
      events: events.map(e => ({ at: e.at, kind: e.kind, subdomain: e.subdomain, orderNo: e.order_no })),
    })
  })

  app.post('/api/ops/tokens/batch', async c => {
    const body = await readJson(c)
    const count = Number(body.count)
    const batch = typeof body.batch === 'string' ? body.batch.trim() : ''
    if (!Number.isInteger(count) || count < 1 || count > MAX_BATCH) return fail(400, 'invalid_count', { max: MAX_BATCH })
    if (!batch || batch.length > 60) return fail(400, 'invalid_batch')
    const tokens = await createTokens(db, count, batch)
    await logEvent(db, 'tokens_batch', { detail: { count, batch } })
    const name = `tokens-${new Date().toISOString().slice(0, 10)}.csv`
    // BOM so Excel opens the Chinese batch name as UTF-8.
    return c.body('﻿' + tokensCsv(tokens, batch), 200, {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${name}"`,
      'cache-control': 'no-store',
    })
  })

  app.get('/api/ops/tokens', async c => {
    const q = (c.req.query('q') ?? '').trim()
    const status = ['unused', 'active', 'revoked'].includes(c.req.query('status') ?? '') ? c.req.query('status')! : ''
    const offset = offsetOf(c)
    const where = `($1 = '' OR upper(t.token_hint) = upper($1) OR u.order_no ILIKE $2 OR s.subdomain ILIKE $2)`
    const from = `FROM tokens t LEFT JOIN users u ON u.id = t.user_id LEFT JOIN sites s ON s.user_id = t.user_id`
    const params = [q, contains(q)]
    const counts = await db.query<{ status: string; n: number }>(
      `SELECT t.status, count(*)::int AS n ${from} WHERE ${where} GROUP BY t.status`, params)
    const rows = await db.query<{
      id: string; token_hint: string; batch: string | null; status: string; activated_at: Date | null
      replaced: boolean; order_no: string | null; subdomain: string | null; user_status: string | null; resets: number
    }>(
      `SELECT t.id, t.token_hint, t.batch, t.status, t.activated_at, t.replaced_by IS NOT NULL AS replaced,
              u.order_no, s.subdomain, u.status AS user_status,
              (SELECT count(*)::int FROM tokens r WHERE r.user_id = t.user_id AND r.replaced_by IS NOT NULL) AS resets
         ${from} WHERE ${where} AND ($3 = '' OR t.status = $3)
        ORDER BY t.created_at DESC, t.id DESC LIMIT ${PAGE + 1} OFFSET $4`,
      [...params, status, offset],
    )
    const n = (s: string) => counts.find(r => r.status === s)?.n ?? 0
    return c.json({
      counts: { all: counts.reduce((sum, r) => sum + r.n, 0), unused: n('unused'), active: n('active'), revoked: n('revoked') },
      items: rows.slice(0, PAGE).map(r => ({
        id: r.id, hint: r.token_hint, batch: r.batch, status: r.status, activatedAt: r.activated_at,
        replaced: r.replaced, orderNo: r.order_no, subdomain: r.subdomain, userBanned: r.user_status === 'banned',
        resets: r.order_no === null ? null : r.resets,
      })),
      next: rows.length > PAGE ? offset + PAGE : null,
    })
  })

  /** A new token for this token's user: the old ones stop working and the user is signed out everywhere. */
  app.post('/api/ops/tokens/:id/reissue', async c => {
    const token = generateToken()
    await db.tx(async q => {
      const [row] = await q.query<{ user_id: string | null; batch: string | null; user_status: string | null }>(
        `SELECT t.user_id, t.batch, u.status AS user_status FROM tokens t LEFT JOIN users u ON u.id = t.user_id
          WHERE t.id::text = $1 FOR UPDATE OF t`, [c.req.param('id')])
      if (!row) return fail(404, 'not_found')
      if (!row.user_id) return fail(409, 'not_activated')
      if (row.user_status === 'banned') return fail(409, 'user_banned')
      const newId = randomUUID()
      await q.query(
        `INSERT INTO tokens (id, user_id, token_hash, token_hint, status, batch, activated_at)
         VALUES ($1, $2, $3, $4, 'active', $5, now())`,
        [newId, row.user_id, sha256(token), tokenHint(token), row.batch],
      )
      await q.query(
        `UPDATE tokens SET status = 'revoked', revoked_at = now(), replaced_by = $2
          WHERE user_id = $1 AND status = 'active' AND id <> $2`, [row.user_id, newId])
      await q.query('DELETE FROM sessions WHERE user_id = $1', [row.user_id])
      await logEvent(q, 'reissue', { userId: row.user_id })
    })
    return c.json({ token })
  })

  app.post('/api/ops/tokens/:id/revoke', async c => {
    await db.tx(async q => {
      const [row] = await q.query<{ id: string; user_id: string | null; status: string }>(
        'SELECT id, user_id, status FROM tokens WHERE id::text = $1 FOR UPDATE', [c.req.param('id')])
      if (!row) return fail(404, 'not_found')
      if (row.status === 'revoked') return fail(409, 'already_revoked')
      await q.query(`UPDATE tokens SET status = 'revoked', revoked_at = now() WHERE id = $1`, [row.id])
      if (row.user_id) await signOutIfNoToken(q, row.user_id)
      await logEvent(q, 'revoke', { userId: row.user_id ?? undefined, detail: { tokenId: row.id } })
    })
    return c.json({ ok: true })
  })

  app.get('/api/ops/sites', async c => {
    const q = (c.req.query('q') ?? '').trim()
    const status = c.req.query('status') ?? ''
    const offset = offsetOf(c)
    const filter = {
      live: `s.status = 'live' AND s.published_version_id IS NOT NULL`,
      unpublished: `s.status = 'live' AND s.published_version_id IS NULL`,
      taken_down: `s.status = 'taken_down'`,
    }[status] ?? 'true'
    const rows = await db.query<{
      id: string; user_id: string; subdomain: string; status: string; has_password: boolean; published_at: Date | null
      photos: number; bytes: number; order_no: string; user_status: string
    }>(
      `SELECT s.id, s.user_id, s.subdomain, s.status, s.password_hash IS NOT NULL AS has_password, v.created_at AS published_at,
              jsonb_array_length(coalesce(v.config, s.draft_config)->'gallery'->'photos') AS photos,
              (SELECT coalesce(sum(a.bytes), 0)::bigint FROM assets a WHERE a.user_id = s.user_id) AS bytes,
              u.order_no, u.status AS user_status
         FROM sites s JOIN users u ON u.id = s.user_id LEFT JOIN site_versions v ON v.id = s.published_version_id
        WHERE ($1 = '' OR s.subdomain ILIKE $2 OR u.order_no ILIKE $2) AND ${filter}
        ORDER BY coalesce(v.created_at, u.activated_at) DESC, s.id DESC LIMIT ${PAGE + 1} OFFSET $3`,
      [q, contains(q), offset],
    )
    const scheme = env.https ? 'https' : 'http'
    return c.json({
      items: rows.slice(0, PAGE).map(r => ({
        id: r.id, userId: r.user_id, subdomain: r.subdomain, url: `${scheme}://${r.subdomain}.${env.domain}${hostPort(c)}`,
        status: r.status, published: r.published_at !== null, publishedAt: r.published_at, hasPassword: r.has_password,
        photos: r.photos, bytes: r.bytes, orderNo: r.order_no, userBanned: r.user_status === 'banned',
      })),
      next: rows.length > PAGE ? offset + PAGE : null,
    })
  })

  const setSiteStatus = (status: 'live' | 'taken_down') => async (c: Context<OpsEnv>) => {
    const [site] = await db.tx(async q => {
      const rows = await q.query<{ subdomain: string; user_id: string; id: string }>(
        'UPDATE sites SET status = $2, updated_at = now() WHERE id::text = $1 RETURNING id, subdomain, user_id',
        [c.req.param('id'), status])
      if (!rows[0]) return fail(404, 'not_found')
      // Restoring a banned user's site lifts the ban; they still need a reissued token to sign in.
      if (status === 'live') await q.query(`UPDATE users SET status = 'active' WHERE id = $1`, [rows[0].user_id])
      await logEvent(q, status === 'live' ? 'restore' : 'takedown',
        { userId: rows[0].user_id, siteId: rows[0].id, detail: { subdomain: rows[0].subdomain } })
      return rows
    })
    deps.cache.invalidate(site!.subdomain)
    return c.json({ ok: true })
  }
  app.post('/api/ops/sites/:id/takedown', setSiteStatus('taken_down'))
  app.post('/api/ops/sites/:id/restore', setSiteStatus('live'))

  /** Site offline, every session and token dead (§16.3). */
  app.post('/api/ops/users/:id/ban', async c => {
    const subdomain = await db.tx(async q => {
      const [user] = await q.query<{ id: string }>(
        `UPDATE users SET status = 'banned' WHERE id::text = $1 RETURNING id`, [c.req.param('id')])
      if (!user) return fail(404, 'not_found')
      const [site] = await q.query<{ id: string; subdomain: string }>(
        `UPDATE sites SET status = 'taken_down', updated_at = now() WHERE user_id = $1 RETURNING id, subdomain`, [user.id])
      await q.query(`UPDATE tokens SET status = 'revoked', revoked_at = now() WHERE user_id = $1 AND status = 'active'`, [user.id])
      await q.query('DELETE FROM sessions WHERE user_id = $1', [user.id])
      await logEvent(q, 'ban', { userId: user.id, siteId: site?.id, detail: { subdomain: site?.subdomain } })
      return site?.subdomain
    })
    if (subdomain) deps.cache.invalidate(subdomain)
    return c.json({ ok: true })
  })

  return app
}

/** Revoking a user's last working token also ends their sessions. */
async function signOutIfNoToken(q: Queryable, userId: string) {
  const [active] = await q.query(`SELECT 1 FROM tokens WHERE user_id = $1 AND status = 'active'`, [userId])
  if (!active) await q.query('DELETE FROM sessions WHERE user_id = $1', [userId])
}

async function diskUsage(dir: string) {
  try {
    await mkdir(dir, { recursive: true })
    const s = await statfs(dir)
    return { total: s.blocks * s.bsize, free: s.bavail * s.bsize }
  } catch {
    return null
  }
}
