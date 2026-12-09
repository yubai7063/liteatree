import { readFile } from 'node:fs/promises'
import { join, normalize } from 'node:path'
import type { Context } from 'hono'
import { escapeHtml, fail, sendFile } from './http'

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

/** index.html of a built SPA, never cached, with optional string edits. Null when the app isn't built. */
export async function serveIndex(c: Context, dist: string, edit: (html: string) => string = html => html) {
  const html = await readFile(join(dist, 'index.html'), 'utf8').catch(() => null)
  if (html === null) return null
  return c.html(edit(html), 200, { 'cache-control': 'no-cache' })
}

const notBuilt = (c: Context, what: string) =>
  c.text(`${what}还没有构建。先运行 pnpm build。`, 503, { 'cache-control': 'no-store' })

/** admin.{domain}: the console SPA (§16.3). Real files first, then index.html for client-side routes. */
export async function consoleApp(c: Context, dist: string) {
  const rel = c.req.path.slice(1)
  if (rel && !rel.endsWith('/')) {
    const file = await serveDistFile(c, dist, rel)
    if (file) return file
    if (rel.startsWith('assets/')) return fail(404, 'not_found')
  }
  return (await serveIndex(c, dist)) ?? notBuilt(c, '控制台')
}

/** {domain}: the landing page (§10.1). The buy link comes from BUY_URL. */
export async function landingApp(c: Context, dist: string, buyUrl: string) {
  const rel = c.req.path.slice(1)
  if (rel && rel !== 'index.html') return (await serveDistFile(c, dist, rel)) ?? c.text('Not found', 404)
  const edit = (html: string) =>
    html.replace(/<meta name="tree:buy" content="[^"]*"\s*\/?>/, `<meta name="tree:buy" content="${escapeHtml(buyUrl)}" />`)
  return (await serveIndex(c, dist, edit)) ?? notBuilt(c, '首页')
}
