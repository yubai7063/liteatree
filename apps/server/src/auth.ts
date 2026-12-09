import { randomUUID } from 'node:crypto'
import { Hono, type Context, type MiddlewareHandler } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { resolveConfig } from '@tree/config'
import { generateToken, normalizeToken, randomId, sha256, sign, tokenHint, verify } from './crypto'
import { logEvent, type Deps } from './deps'
import { clientIp, fail, readJson } from './http'
import { activationOpen, readSettings } from './settings'
import { subdomainUnavailable } from './sites'
import type { Queryable } from './db'

export type AdminEnv = { Variables: { userId: string; sessionId: string } }

const SESSION_COOKIE = 'sid'
const ACTIVATION_COOKIE = 'act'
const SESSION_DAYS = 30
const ACTIVATION_MINUTES = 30

interface ActivationClaim { t: string; exp: number }

/** Session cookie: HttpOnly, SameSite=Lax, no Domain attribute, so it stays on admin.{domain} (§4.2). */
async function startSession(c: Context, deps: Deps, q: Queryable, userId: string) {
  const value = randomId()
  const expires = new Date(deps.now().getTime() + SESSION_DAYS * 86_400_000)
  await q.query('INSERT INTO sessions (id, user_id, expires_at) VALUES ($1, $2, $3)', [sha256(value), userId, expires])
  setCookie(c, SESSION_COOKIE, value, { httpOnly: true, secure: deps.env.https, sameSite: 'Lax', path: '/', expires })
}

/** Resolves the session cookie to an active user, or null. */
async function sessionUser(c: Context, deps: Deps) {
  const value = getCookie(c, SESSION_COOKIE)
  if (!value) return null
  const id = sha256(value)
  const [row] = await deps.db.query<{ user_id: string }>(
    `SELECT s.user_id FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = $1 AND s.expires_at > $2 AND u.status = 'active'`,
    [id, deps.now()],
  )
  return row ? { userId: row.user_id, sessionId: id } : null
}

export const requireUser = (deps: Deps): MiddlewareHandler<AdminEnv> => async (c, next) => {
  const session = await sessionUser(c, deps)
  if (!session) return fail(401, 'unauthorized')
  c.set('userId', session.userId)
  c.set('sessionId', session.sessionId)
  await next()
}

function activationClaim(c: Context, deps: Deps): ActivationClaim | null {
  const claim = verify<ActivationClaim>(deps.env.secret, getCookie(c, ACTIVATION_COOKIE))
  return claim && claim.exp > deps.now().getTime() ? claim : null
}

export function authRoutes(deps: Deps) {
  const app = new Hono<AdminEnv>()
  const { db } = deps

  app.post('/api/auth/login', async c => {
    if (!deps.limiters.login.hit(clientIp(c, deps.env.trustProxy))) return fail(429, 'rate_limited')
    const body = await readJson(c)
    const token = typeof body.token === 'string' ? normalizeToken(body.token) : null
    if (!token) return fail(401, 'token_invalid')
    const [row] = await db.query<{ id: string; status: string; user_id: string | null; user_status: string | null }>(
      `SELECT t.id, t.status, t.user_id, u.status AS user_status
         FROM tokens t LEFT JOIN users u ON u.id = t.user_id WHERE t.token_hash = $1`,
      [sha256(token)],
    )
    if (!row) return fail(401, 'token_invalid')
    if (row.status === 'revoked' || row.user_status === 'banned') return fail(401, 'token_revoked')
    if (row.status === 'active') {
      await startSession(c, deps, db, row.user_id!)
      return c.json({ state: 'ready' })
    }
    if (!activationOpen(await readSettings(db), deps.now())) return fail(403, 'activation_closed')
    const claim: ActivationClaim = { t: row.id, exp: deps.now().getTime() + ACTIVATION_MINUTES * 60_000 }
    setCookie(c, ACTIVATION_COOKIE, sign(deps.env.secret, claim), {
      httpOnly: true, secure: deps.env.https, sameSite: 'Lax', path: '/', maxAge: ACTIVATION_MINUTES * 60,
    })
    return c.json({ state: 'activate' })
  })

  app.get('/api/subdomains/:name', async c => {
    if (!activationClaim(c, deps) && !(await sessionUser(c, deps))) return fail(401, 'unauthorized')
    if (!deps.limiters.subdomain.hit(clientIp(c, deps.env.trustProxy))) return fail(429, 'rate_limited')
    const { sensitiveWords } = await readSettings(db)
    const reason = await subdomainUnavailable(db, c.req.param('name'), sensitiveWords, deps.now())
    return c.json(reason ? { available: false, reason } : { available: true })
  })

  app.post('/api/activate', async c => {
    const claim = activationClaim(c, deps)
    if (!claim) return fail(401, 'activation_expired')
    const body = await readJson(c)
    const orderNo = typeof body.orderNo === 'string' ? body.orderNo.trim() : ''
    if (!orderNo || orderNo.length > 64) return fail(400, 'invalid_order_no')
    if (body.agreed !== true) return fail(400, 'not_agreed')
    const subdomain = typeof body.subdomain === 'string' ? body.subdomain : ''
    const settings = await readSettings(db)
    if (!activationOpen(settings, deps.now())) return fail(403, 'activation_closed')

    const userId = await db.tx(async q => {
      const [token] = await q.query<{ status: string }>('SELECT status FROM tokens WHERE id = $1 FOR UPDATE', [claim.t])
      if (token?.status !== 'unused') return fail(401, 'activation_expired')
      const reason = await subdomainUnavailable(q, subdomain, settings.sensitiveWords, deps.now())
      if (reason) return fail(409, 'subdomain_unavailable', { reason })
      const userId = randomUUID()
      const siteId = randomUUID()
      await q.query('INSERT INTO users (id, order_no) VALUES ($1, $2)', [userId, orderNo])
      await q.query(`UPDATE tokens SET status = 'active', user_id = $2, activated_at = now() WHERE id = $1`, [claim.t, userId])
      await q.query(
        'INSERT INTO sites (id, user_id, subdomain, draft_config) VALUES ($1, $2, $3, $4)',
        [siteId, userId, subdomain, JSON.stringify(resolveConfig({ theme: 'aurora-peaks' }))],
      )
      await logEvent(q, 'activate', { userId, siteId, detail: { subdomain } })
      return userId
    }).catch(error => {
      // Two activations racing for one name: the unique index decides.
      if (error?.code === '23505' && String(error.constraint ?? error.detail).includes('subdomain'))
        return fail(409, 'subdomain_unavailable', { reason: 'taken' })
      throw error
    })

    deleteCookie(c, ACTIVATION_COOKIE, { path: '/' })
    await startSession(c, deps, db, userId)
    return c.json({ state: 'ready' })
  })

  app.post('/api/auth/logout', async c => {
    const value = getCookie(c, SESSION_COOKIE)
    if (value) await db.query('DELETE FROM sessions WHERE id = $1', [sha256(value)])
    deleteCookie(c, SESSION_COOKIE, { path: '/' })
    return c.json({ ok: true })
  })

  app.post('/api/auth/reset-token', requireUser(deps), async c => {
    const userId = c.get('userId')
    const token = generateToken()
    await db.tx(async q => {
      const newId = randomUUID()
      const [old] = await q.query<{ batch: string | null }>(
        `SELECT batch FROM tokens WHERE user_id = $1 AND status = 'active' ORDER BY activated_at DESC LIMIT 1`, [userId])
      await q.query(
        `INSERT INTO tokens (id, user_id, token_hash, token_hint, status, batch, activated_at)
         VALUES ($1, $2, $3, $4, 'active', $5, now())`,
        [newId, userId, sha256(token), tokenHint(token), old?.batch ?? null],
      )
      await q.query(
        `UPDATE tokens SET status = 'revoked', revoked_at = now(), replaced_by = $2
          WHERE user_id = $1 AND status = 'active' AND id <> $2`,
        [userId, newId],
      )
      // A reset usually means the old token leaked: sign out everywhere else (§16.3).
      await q.query('DELETE FROM sessions WHERE user_id = $1 AND id <> $2', [userId, c.get('sessionId')])
      await logEvent(q, 'reset_token', { userId })
    })
    return c.json({ token })
  })

  return app
}
