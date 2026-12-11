import { join, normalize } from 'node:path'
import type { Context } from 'hono'
import { sendFile } from './http'

/** A path inside dist, or null if it tries to leave it. */
export function distPath(dist: string, rel: string): string | null {
  let clean: string
  try {
    clean = normalize(decodeURIComponent(rel) || 'index.html')
  } catch {
    return null
  }
  if (clean.startsWith('..') || clean.startsWith('/')) return null
  return join(dist, clean)
}

/** Vite output: hashed files under assets/ never change; HTML always revalidates so a deploy shows up at once. */
const cacheFor = (rel: string) =>
  rel.startsWith('assets/') ? 'public, max-age=31536000, immutable'
  : rel === '' || rel.endsWith('.html') ? 'no-cache'
  : 'public, max-age=3600'

export async function serveDistFile(c: Context, dist: string, rel: string) {
  const path = distPath(dist, rel)
  if (!path) return null
  return sendFile(c, path, { 'cache-control': cacheFor(rel) })
}
