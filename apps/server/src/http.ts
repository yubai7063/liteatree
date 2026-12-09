import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { Readable } from 'node:stream'
import type { Context } from 'hono'
import { getConnInfo } from '@hono/node-server/conninfo'

/** Thrown by handlers; rendered as `{ error: code, ...extra }` (ARCHITECTURE §16.1). */
export class ApiError extends Error {
  constructor(public status: number, public code: string, public extra: Record<string, unknown> = {}) {
    super(code)
  }
}
export const fail = (status: number, code: string, extra?: Record<string, unknown>): never => {
  throw new ApiError(status, code, extra)
}

/** JSON object body, or 400. */
export async function readJson(c: Context): Promise<Record<string, any>> {
  const body: unknown = await c.req.json().catch(() => null)
  return body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, any>) : fail(400, 'bad_request')
}

export function clientIp(c: Context, trustProxy: boolean): string {
  if (trustProxy) {
    const forwarded = c.req.header('x-forwarded-for')?.split(',').pop()?.trim()
    if (forwarded) return forwarded
  }
  try {
    return getConnInfo(c).remote.address ?? 'unknown'
  } catch {
    return 'unknown' // app.request() in tests has no socket
  }
}

/** Host header without port, lowercased. */
export const hostname = (c: Context) =>
  (c.req.header('host') ?? new URL(c.req.url).host).toLowerCase().replace(/:\d+$/, '')
/** ":8787" in dev, "" behind Caddy on 443. */
export const hostPort = (c: Context) => (c.req.header('host') ?? new URL(c.req.url).host).match(/:\d+$/)?.[0] ?? ''

export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!)

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
  '.wasm': 'application/wasm', '.tflite': 'application/octet-stream', '.binarypb': 'application/octet-stream',
  '.data': 'application/octet-stream', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4',
}
export const typeOf = (path: string) => TYPES[path.slice(path.lastIndexOf('.'))] ?? 'application/octet-stream'

/** Streams a file with a single-range Range response (Safari won't play audio without it). Returns null if missing. */
export async function sendFile(c: Context, path: string, headers: Record<string, string>): Promise<Response | null> {
  const info = await stat(path).catch(() => null)
  if (!info?.isFile()) return null
  const size = info.size
  const base = { 'content-type': typeOf(path), 'accept-ranges': 'bytes', ...headers }
  const range = c.req.header('range')?.match(/^bytes=(\d*)-(\d*)$/)
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : size - Number(range[2])
    let end = range[1] && range[2] ? Number(range[2]) : size - 1
    start = Math.max(0, start)
    end = Math.min(end, size - 1)
    if (start > end) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } })
    return new Response(stream(path, start, end), {
      status: 206,
      headers: { ...base, 'content-length': String(end - start + 1), 'content-range': `bytes ${start}-${end}/${size}` },
    })
  }
  if (c.req.method === 'HEAD') return new Response(null, { headers: { ...base, 'content-length': String(size) } })
  return new Response(stream(path, 0, size - 1), { headers: { ...base, 'content-length': String(size) } })
}

const stream = (path: string, start: number, end: number) =>
  Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream
