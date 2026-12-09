import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Hono, type Context } from 'hono'
import { getCookie, setCookie } from 'hono/cookie'
import { verify as verifyPassword } from '@node-rs/argon2'
import type { TreeConfig } from '@tree/config'
import { sign, verify } from './crypto'
import type { Deps } from './deps'
import { clientIp, escapeHtml, fail, hostname } from './http'
import { serveDistFile } from './static'
import { findAsset, serveAsset } from './media'
import { downPage, draftPage, missingPage, PAGE_CSP, passwordPage } from './pages'
import { contentSecurityPolicy, scriptHash } from './security'
import type { PublicSite } from './sites'

type ViewerEnv = { Variables: { sub: string } }

const UNLOCK_COOKIE = 'unlock'
const UNLOCK_DAYS = 7

interface UnlockClaim { s: string; v: number; exp: number }

/** Serves apps/viewer's build output under /_v/ on both the admin and the {sub} hosts. */
export async function viewerStatic(c: Context, viewerDist: string) {
  return (await serveDistFile(c, viewerDist, c.req.path.slice('/_v/'.length))) ?? fail(404, 'not_found')
}

/** The inline script carrying the published config (§3.2). JSON is escaped so text can't close the script tag. */
export function treeScript(config: TreeConfig) {
  const json = JSON.stringify(config).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
  return `window.__TREE__=${json}`
}

/** Inlines the published config, title and OG tags into the viewer's index.html. */
export function injectTree(html: string, config: TreeConfig, script = treeScript(config)) {
  const title = escapeHtml(config.text.pageTitle || 'Merry Christmas')
  const description = escapeHtml(config.text.message)
  const head = `<title>${title}</title>
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta name="description" content="${description}" />
    <script>${script}</script>`
  return html.replace(/<title>[\s\S]*?<\/title>/, () => head)
}

export function viewerRoutes(deps: Deps) {
  const app = new Hono<ViewerEnv>()
  const { env } = deps
  // Only reached for {sub}.{domain} hosts (app.ts), so the subdomain is the first label.
  app.use('*', async (c, next) => {
    c.set('sub', hostname(c).slice(0, -env.domain.length - 1))
    await next()
  })

  const unlocked = (c: Context, site: PublicSite) => {
    if (!site.passwordHash) return true
    const claim = verify<UnlockClaim>(env.secret, getCookie(c, UNLOCK_COOKIE))
    return !!claim && claim.s === site.siteId && claim.v === site.passwordVer && claim.exp > deps.now().getTime()
  }

  app.get('/', async c => {
    const sub = c.get('sub')
    const site = await deps.cache.get(sub)
    const csp = { 'content-security-policy': PAGE_CSP }
    if (!site) return c.html(missingPage(`${sub}.${env.domain}`), 404, csp)
    if (site.status === 'taken_down') return c.html(downPage(), 410, csp)
    if (!site.config) return c.html(draftPage(), 404, csp)
    if (!unlocked(c, site)) return c.html(passwordPage('ask'), 401, { ...csp, 'cache-control': 'no-store' })
    const html = await readFile(join(env.viewerDist, 'index.html'), 'utf8')
    const script = treeScript(site.config)
    return c.html(injectTree(html, site.config, script), 200, {
      'cache-control': 'no-store',
      'content-security-policy': contentSecurityPolicy([scriptHash(script)]),
    })
  })

  app.post('/_/unlock', async c => {
    const sub = c.get('sub')
    const site = await deps.cache.get(sub)
    if (!site?.passwordHash) return c.redirect('/', 303)
    const headers = { 'cache-control': 'no-store', 'content-security-policy': PAGE_CSP }
    if (!deps.limiters.unlock.hit(clientIp(c, env.trustProxy) + '|' + sub)) return c.html(passwordPage('limit'), 429, headers)
    const form = await c.req.parseBody().catch(() => ({} as Record<string, unknown>))
    const password = typeof form.password === 'string' ? form.password : ''
    const ok = password.length > 0 && password.length <= 32 && await verifyPassword(site.passwordHash, password).catch(() => false)
    if (!ok) return c.html(passwordPage('wrong'), 401, headers)
    const claim: UnlockClaim = { s: site.siteId, v: site.passwordVer, exp: deps.now().getTime() + UNLOCK_DAYS * 86_400_000 }
    // No Domain attribute: the cookie stays on this one subdomain (§7).
    setCookie(c, UNLOCK_COOKIE, sign(env.secret, claim), {
      httpOnly: true, secure: env.https, sameSite: 'Lax', path: '/', maxAge: UNLOCK_DAYS * 86_400,
    })
    return c.redirect('/', 303)
  })

  // Only files the published version uses, and only past the password (§7: whole-site protection).
  app.get('/media/:id/:size', async c => {
    const site = await deps.cache.get(c.get('sub'))
    const id = c.req.param('id')
    if (!site?.config || site.status !== 'live' || !site.assetIds.has(id) || !unlocked(c, site)) return fail(404, 'not_found')
    const asset = await findAsset(deps.db, id, site.userId)
    return serveAsset(c, env.mediaDir, asset, c.req.param('size'), 'private, max-age=86400')
  })

  app.get('/_v/*', c => viewerStatic(c, env.viewerDist))

  return app
}
