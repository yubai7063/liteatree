import { createHash } from 'node:crypto'
import type { MiddlewareHandler } from 'hono'

/** CSP source for one inline script, so pages need neither 'unsafe-inline' nor a nonce. */
export const scriptHash = (code: string) => `'sha256-${createHash('sha256').update(code, 'utf8').digest('base64')}'`

/**
 * One policy for every host (ARCHITECTURE §15 P4). Everything is same-origin: fonts, MediaPipe and the
 * bundled audio ship in the builds, media comes from /media. Inline scripts are allowed only by hash.
 * - 'wasm-unsafe-eval': MediaPipe Hands (gesture control) compiles WebAssembly.
 * - style 'unsafe-inline': React style attributes and the status pages' <style>.
 * - blob: images/audio previews before upload (console), local music files (viewer), the CSV download.
 * - frame-ancestors 'self': only the console embeds the viewer, same-origin (§9).
 */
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

/** Adds the security headers to every response. A route that inlines a script sets its own CSP first. */
export function securityHeaders(https: boolean): MiddlewareHandler {
  return async (c, next) => {
    await next()
    // Sub-app responses (app.fetch) can carry immutable headers; copy before editing.
    const res = new Response(c.res.body, c.res)
    const set = (name: string, value: string) => {
      if (!res.headers.has(name)) res.headers.set(name, value)
    }
    set('content-security-policy', DEFAULT_CSP)
    set('x-content-type-options', 'nosniff')
    set('referrer-policy', 'strict-origin-when-cross-origin')
    // Camera: the viewer's gesture control (MediaPipe). Nothing else is used.
    set('permissions-policy', 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()')
    set('cross-origin-opener-policy', 'same-origin')
    if (https) set('strict-transport-security', 'max-age=15552000')
    c.res = undefined
    c.res = res
  }
}
