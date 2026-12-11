import { createHash } from 'node:crypto'
import type { Context, MiddlewareHandler } from 'hono'

/** CSP source for one inline script, so pages need neither 'unsafe-inline' nor a nonce. */
export const scriptHash = (code: string) => `'sha256-${createHash('sha256').update(code, 'utf8').digest('base64')}'`

export function contentSecurityPolicy(inlineScripts: string[] = []) {
  return [
    "default-src 'self'",
    `script-src 'self' 'wasm-unsafe-eval' ${inlineScripts.join(' ')}`.trim(),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "font-src 'self' data:",
    "connect-src 'self' data: blob:",
    "worker-src 'self' blob:",
    "frame-src 'self'",
    "frame-ancestors 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ')
}

const DEFAULT_CSP = contentSecurityPolicy()

export function isHttps(c: Context, trustProxy: boolean): boolean {
  if (trustProxy) {
    const proto = c.req.header('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase()
    if (proto === 'https') return true
    if (proto === 'http') return false
  }
  return c.req.url.startsWith('https://')
}

export function securityHeaders(trustProxy: boolean): MiddlewareHandler {
  return async (c, next) => {
    await next()
    const res = new Response(c.res.body, c.res)
    const set = (name: string, value: string) => {
      if (!res.headers.has(name)) res.headers.set(name, value)
    }
    set('content-security-policy', DEFAULT_CSP)
    set('x-content-type-options', 'nosniff')
    set('referrer-policy', 'strict-origin-when-cross-origin')
    set('permissions-policy', 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()')
    set('cross-origin-opener-policy', 'same-origin')
    if (isHttps(c, trustProxy)) set('strict-transport-security', 'max-age=15552000')
    c.res = undefined
    c.res = res
  }
}
