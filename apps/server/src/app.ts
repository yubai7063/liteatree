import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { getCookie, setCookie } from 'hono/cookie'
import { ZodError } from 'zod'
import type { TreeConfig } from '@tree/config'
import { safeEqual, sign, verify } from './crypto'
import type { Env } from './env'
import { ApiError, clientIp, escapeHtml, fail, readJson, sendFile } from './http'
import { audioType, formFiles, imageType, MEDIA_LIMITS } from './media'
import { createLimiters, type Limiters } from './ratelimit'
import { contentSecurityPolicy, isHttps, scriptHash, securityHeaders } from './security'
import { serveDistFile } from './static'
import { LocalStore, MAX_PHOTOS, type MediaSize, type SiteAccess } from './store'

const UNLOCK_COOKIE = 'tree_unlock'
const UNLOCK_DAYS = 30
const MB = 1024 ** 2

interface UnlockClaim {
  v: string
  exp: number
}

export interface BootPayload {
  locked: boolean
  intro: {
    pageTitle: string
    name: string
    message: string
    introText: string
  }
  config?: TreeConfig
}

export interface AppOptions {
  env: Env
  store: LocalStore
  secret: string
  limiters?: Limiters
  now?: () => Date
}

function escapeJson(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

export function bootScript(payload: BootPayload): string {
  const parts = [`window.__TREE_BOOT__=${escapeJson(payload)}`]
  if (!payload.locked && payload.config) {
    parts.push(`window.__TREE__=${escapeJson(payload.config)}`)
  }
  return parts.join(';')
}

export function injectBoot(html: string, payload: BootPayload, script = bootScript(payload)): string {
  const title = escapeHtml(payload.intro.pageTitle || 'Merry Christmas')
  const description = escapeHtml(payload.locked ? '' : payload.intro.message)
  const head = `<title>${title}</title>
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta name="description" content="${description}" />
    <script>${script}</script>`
  return html.replace(/<title>[\s\S]*?<\/title>/, () => head)
}

export function createApp(options: AppOptions) {
  const { env, store, secret } = options
  const now = options.now ?? (() => new Date())
  const limiters = options.limiters ?? createLimiters(() => now().getTime())
  const app = new Hono()

  app.use('*', securityHeaders(env.trustProxy))

  app.onError((error, c) => {
    if (error instanceof ApiError) return c.json({ error: error.code, ...error.extra }, error.status as never)
    if (error instanceof ZodError) return c.json({ error: 'invalid_config', issues: error.issues }, 400)
    if (error instanceof Error && error.message.startsWith('photo_limit_exceeded:')) {
      return c.json({ error: 'photo_limit_exceeded', max: MAX_PHOTOS }, 400)
    }
    console.error(error)
    return c.json({ error: 'internal_error' }, 500)
  })

  function isUnlocked(c: Context, access: SiteAccess): boolean {
    if (!access.password) return true
    const claim = verify<UnlockClaim>(secret, getCookie(c, UNLOCK_COOKIE))
    return !!claim && claim.v === access.version && claim.exp > now().getTime()
  }

  async function requireUnlocked(c: Context): Promise<SiteAccess> {
    const access = await store.readAccess()
    if (!isUnlocked(c, access)) fail(401, 'locked')
    return access
  }

  app.get('/health', c => c.json({ ok: true }))

  // Viewer static assets stay public so the intro/password screen can render before unlock.
  app.get('/_v/*', async c => {
    const rel = c.req.path.slice('/_v/'.length)
    return (await serveDistFile(c, env.viewerDist, rel)) ?? fail(404, 'not_found')
  })

  // Main entry point: any host, root path.
  app.get('/', async c => {
    const html = await readFile(join(env.viewerDist, 'index.html'), 'utf8').catch(() => null)
    if (html === null) {
      return c.text('前端尚未构建，请先运行 pnpm build。', 503, { 'cache-control': 'no-store' })
    }
    const [access, config] = await Promise.all([store.readAccess(), store.readConfig()])
    const unlocked = isUnlocked(c, access)
    const payload: BootPayload = unlocked
      ? {
          locked: false,
          intro: {
            pageTitle: config.text.pageTitle,
            name: config.text.name,
            message: config.text.message,
            introText: config.text.introText,
          },
          config,
        }
      : {
          locked: true,
          intro: {
            pageTitle: config.text.pageTitle,
            name: config.text.name,
            message: config.text.message,
            introText: config.text.introText,
          },
        }
    const script = bootScript(payload)
    return c.html(injectBoot(html, payload, script), 200, {
      'cache-control': 'no-store',
      'content-security-policy': contentSecurityPolicy([scriptHash(script)]),
    })
  })

  // Unlock via password on the intro screen.
  app.post('/api/unlock', async c => {
    const access = await store.readAccess()
    if (!access.password) {
      const config = await store.readConfig()
      return c.json({ ok: true, config })
    }
    if (!limiters.unlock.hit(clientIp(c, env.trustProxy))) {
      return fail(429, 'too_many_attempts')
    }
    const body = await readJson(c)
    const password = typeof body.password === 'string' ? body.password : ''
    if (!password || !safeEqual(password, access.password)) {
      return fail(401, 'wrong_password')
    }
    const claim: UnlockClaim = {
      v: access.version,
      exp: now().getTime() + UNLOCK_DAYS * 86_400_000,
    }
    setCookie(c, UNLOCK_COOKIE, sign(secret, claim), {
      httpOnly: true,
      secure: isHttps(c, env.trustProxy),
      sameSite: 'Lax',
      path: '/',
      maxAge: UNLOCK_DAYS * 86_400,
    })
    const config = await store.readConfig()
    return c.json({ ok: true, config })
  })

  // Config read/write (protected when password is set).
  app.get('/api/config', async c => {
    await requireUnlocked(c)
    return c.json({ config: await store.readConfig() })
  })

  app.put('/api/config', bodyLimit({ maxSize: 2 * MB, onError: () => fail(413, 'payload_too_large') }), async c => {
    await requireUnlocked(c)
    const body = await readJson(c)
    const next = await store.writeConfig(body.config ?? body)
    return c.json({ config: next })
  })

  // Media upload/delete/serve (protected when password is set).
  const tooLarge = { onError: () => fail(413, 'file_too_large') }

  app.post('/api/media/photo', bodyLimit({ maxSize: MEDIA_LIMITS.thumb + MEDIA_LIMITS.large + MB, ...tooLarge }), async c => {
    await requireUnlocked(c)
    const current = await store.readConfig()
    if (current.gallery.photos.length >= MAX_PHOTOS) {
      return fail(400, 'photo_limit_exceeded', { max: MAX_PHOTOS })
    }
    const form = await formFiles(c, ['thumb', 'large'])
    const thumbType = imageType(form.thumb)
    const largeType = imageType(form.large)
    if (!thumbType || !largeType) return fail(415, 'unsupported_type')
    if (form.thumb.length > MEDIA_LIMITS.thumb || form.large.length > MEDIA_LIMITS.large) {
      return fail(413, 'file_too_large')
    }
    return c.json(await store.savePhoto({ thumb: [thumbType, form.thumb], large: [largeType, form.large] }))
  })

  app.post('/api/media/audio', bodyLimit({ maxSize: MEDIA_LIMITS.audio + MB, ...tooLarge }), async c => {
    await requireUnlocked(c)
    const { file } = await formFiles(c, ['file'])
    const type = audioType(file)
    if (!type) return fail(415, 'unsupported_type')
    if (file.length > MEDIA_LIMITS.audio) return fail(413, 'file_too_large')
    return c.json(await store.saveAudio(type, file))
  })

  app.delete('/api/media/:id', async c => {
    await requireUnlocked(c)
    await store.deleteMedia(c.req.param('id'))
    return c.json({ ok: true })
  })

  app.get('/media/:id/:size', async c => {
    await requireUnlocked(c)
    const size = c.req.param('size')
    if (size !== 'thumb' && size !== 'large' && size !== 'audio') return fail(404, 'not_found')
    const filePath = await store.findMedia(c.req.param('id'), size as MediaSize)
    if (!filePath) return fail(404, 'not_found')
    return (await sendFile(c, filePath, { 'cache-control': 'private, max-age=86400' })) ?? fail(404, 'not_found')
  })

  app.notFound(c => c.json({ error: 'not_found' }, 404))

  return app
}
