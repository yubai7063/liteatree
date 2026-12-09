import { Hono, type Context } from 'hono'
import { authRoutes, type AdminEnv } from './auth'
import type { Deps } from './deps'
import { ApiError, hostname } from './http'
import { mediaRoutes } from './media'
import { activationOpen, readSettings } from './settings'
import { siteRoutes } from './site'
import { viewerRoutes, viewerStatic } from './viewer'

export type HostKind = { kind: 'apex' } | { kind: 'admin' } | { kind: 'site'; sub: string } | null

/** ARCHITECTURE §3.1. One label under the domain; anything deeper or foreign is not ours. */
export function classifyHost(host: string, domain: string): HostKind {
  if (host === domain || host === 'www.' + domain) return { kind: 'apex' }
  if (!host.endsWith('.' + domain)) return null
  const label = host.slice(0, -domain.length - 1)
  if (!label || label.includes('.')) return null
  return label === 'admin' ? { kind: 'admin' } : { kind: 'site', sub: label }
}

const onError = (error: Error, c: Context) => {
  if (error instanceof ApiError) return c.json({ error: error.code, ...error.extra }, error.status as 400)
  console.error(error)
  return c.json({ error: 'internal' }, 500)
}

function adminApp(deps: Deps) {
  const app = new Hono<AdminEnv>()
  app.onError(onError)

  // Second CSRF layer next to SameSite=Lax (§16.1): writes must come from this origin.
  app.use('/api/*', async (c, next) => {
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
      const origin = c.req.header('origin')
      let sameOrigin = false
      try {
        sameOrigin = !!origin && new URL(origin).host === c.req.header('host')
      } catch {}
      if (!sameOrigin) return c.json({ error: 'bad_origin' }, 403)
    }
    await next()
  })

  app.get('/api/meta', async c => {
    const settings = await readSettings(deps.db)
    return c.json({
      domain: deps.env.domain,
      activationOpen: activationOpen(settings, deps.now()),
      shutdownAt: settings.shutdownAt,
      noticeFrom: settings.noticeFrom,
    })
  })
  app.route('/', authRoutes(deps))
  app.route('/', siteRoutes(deps))
  app.route('/', mediaRoutes(deps))
  // Console preview iframe: the viewer build, same-origin with the console (§9).
  app.get('/_v/*', c => viewerStatic(c, deps.env.viewerDist))
  app.all('/api/*', c => c.json({ error: 'not_found' }, 404))
  // The console SPA arrives in P3.
  app.get('*', c => c.text('控制台将在 P3 上线', 404))
  return app
}

export function createApp(deps: Deps) {
  const admin = adminApp(deps)
  const viewer = viewerRoutes(deps)
  viewer.onError(onError)

  const app = new Hono()
  app.all('*', c => {
    const host = classifyHost(hostname(c), deps.env.domain)
    if (host?.kind === 'admin') return admin.fetch(c.req.raw, c.env)
    if (host?.kind === 'site') return viewer.fetch(c.req.raw, c.env)
    // The landing page arrives in P3.
    if (host?.kind === 'apex') return c.text('点亮一棵树', 200)
    return c.text('Not found', 404)
  })
  return app
}
