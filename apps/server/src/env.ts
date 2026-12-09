import { fileURLToPath } from 'node:url'

export interface Env {
  /** Apex domain: {APP_DOMAIN}, admin.{APP_DOMAIN}, {sub}.{APP_DOMAIN} (ARCHITECTURE §2). */
  domain: string
  /** HMAC key for the activation and access-password cookies. */
  secret: string
  /** Media root: files live at {mediaDir}/u/{userId}/ (§3). */
  mediaDir: string
  /** Daily pg_dump files written by the backup container (deploy/backup.sh). Read-only here. */
  backupDir: string
  /** apps/viewer build output, built with base /_v/. */
  viewerDist: string
  /** apps/console build output, served on admin.{domain}. */
  consoleDist: string
  /** apps/landing build output, served on {domain}. */
  landingDist: string
  /** Where the landing page's 「去购买」 link points. Empty hides the link. */
  buyUrl: string
  /** Secure cookies and https links. Off for http://*.localhost in dev. */
  https: boolean
  /** Behind the reverse proxy (Nginx Proxy Manager): take the client IP from the last X-Forwarded-For entry. */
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
    backupDir: source.BACKUP_DIR ?? (local ? fileURLToPath(new URL('../.data/backup', import.meta.url)) : '/data/backup'),
    viewerDist: source.VIEWER_DIST ?? fileURLToPath(new URL('../../viewer/dist', import.meta.url)),
    consoleDist: source.CONSOLE_DIST ?? fileURLToPath(new URL('../../console/dist', import.meta.url)),
    landingDist: source.LANDING_DIST ?? fileURLToPath(new URL('../../landing/dist', import.meta.url)),
    buyUrl: source.BUY_URL ?? '',
    https: !local,
    trustProxy: source.TRUST_PROXY === '1',
  }
}
