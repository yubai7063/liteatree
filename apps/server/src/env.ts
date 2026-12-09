import { fileURLToPath } from 'node:url'

export interface Env {
  /** Apex domain: {APP_DOMAIN}, admin.{APP_DOMAIN}, {sub}.{APP_DOMAIN} (ARCHITECTURE §2). */
  domain: string
  /** HMAC key for the activation and access-password cookies. */
  secret: string
  /** Media root: files live at {mediaDir}/u/{userId}/ (§3). */
  mediaDir: string
  /** apps/viewer build output, built with base /_v/. */
  viewerDist: string
  /** Secure cookies and https links. Off for http://*.localhost in dev. */
  https: boolean
  /** Behind Caddy: take the client IP from the last X-Forwarded-For entry. */
  trustProxy: boolean
}

export function readEnv(source = process.env): Env & { databaseUrl: string; port: number } {
  const need = (name: string) => {
    const value = source[name]
    if (!value) throw new Error(`missing env ${name} (see apps/server/.env.example)`)
    return value
  }
  const domain = need('APP_DOMAIN')
  const secret = need('APP_SECRET')
  if (secret.length < 32) throw new Error('APP_SECRET must be at least 32 characters')
  const local = domain === 'localhost'
  return {
    domain,
    secret,
    databaseUrl: need('DATABASE_URL'),
    port: Number(source.PORT ?? 8787),
    mediaDir: source.MEDIA_DIR ?? (local ? fileURLToPath(new URL('../.data/media', import.meta.url)) : '/data/media'),
    viewerDist: source.VIEWER_DIST ?? fileURLToPath(new URL('../../viewer/dist', import.meta.url)),
    https: !local,
    trustProxy: source.TRUST_PROXY === '1',
  }
}
