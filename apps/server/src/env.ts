import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

export interface Env {
  port: number
  host: string
  dataDir: string
  viewerDist: string
  secret?: string
  trustProxy: boolean
}

export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const port = Number(source.PORT || 8787)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`Invalid PORT: ${source.PORT}`)
  return {
    port,
    host: source.HOST || '0.0.0.0',
    dataDir: resolve(root, source.DATA_DIR || '.data'),
    viewerDist: resolve(root, source.VIEWER_DIST || '../viewer/dist'),
    secret: source.APP_SECRET?.trim() || undefined,
    trustProxy: source.TRUST_PROXY !== 'false',
  }
}
