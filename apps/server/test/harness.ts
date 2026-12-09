import { randomUUID } from 'node:crypto'
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PGlite, types } from '@electric-sql/pglite'
import { createApp } from '../src/app'
import { generateToken, sha256, tokenHint } from '../src/crypto'
import { migrate, type Db, type Queryable } from '../src/db'
import type { Deps } from '../src/deps'
import { createLimiters } from '../src/ratelimit'
import { SiteCache } from '../src/sites'

/** Postgres in-process (PGlite), wrapped in the same Db interface the server uses with pg. */
function pglite(): Db {
  const pg = new PGlite({ parsers: { [types.INT8]: Number } })
  const wrap = (q: { query: PGlite['query'] }): Queryable => ({
    query: async (sql, params) => (await q.query(sql, params as any[])).rows as any[],
  })
  return { ...wrap(pg), tx: fn => pg.transaction(tx => fn(wrap(tx))), close: () => pg.close() }
}

export async function setup() {
  const db = pglite()
  await migrate(db)
  const root = await mkdtemp(join(tmpdir(), 'tree-server-'))
  const viewerDist = join(root, 'viewer')
  await mkdir(join(viewerDist, 'assets'), { recursive: true })
  await writeFile(join(viewerDist, 'index.html'),
    '<!doctype html><html><head><title>Merry Christmas</title><script type="module" src="/_v/assets/main.js"></script></head><body></body></html>')
  await writeFile(join(viewerDist, 'assets', 'main.js'), 'console.log(1)')
  const consoleDist = join(root, 'console')
  await mkdir(join(consoleDist, 'assets'), { recursive: true })
  await writeFile(join(consoleDist, 'index.html'), '<!doctype html><title>控制台</title><div id="root"></div>')
  await writeFile(join(consoleDist, 'assets', 'app.js'), 'console.log(2)')
  const landingDist = join(root, 'landing')
  await mkdir(landingDist, { recursive: true })
  await writeFile(join(landingDist, 'index.html'), '<!doctype html><meta name="tree:buy" content="" /><title>点亮一棵树</title>')
  let clock = Date.parse('2026-12-20T12:00:00Z')
  const deps: Deps = {
    db,
    env: {
      domain: 'tree.test', secret: 'x'.repeat(32), mediaDir: join(root, 'media'), backupDir: join(root, 'backup'), viewerDist, https: false, trustProxy: true,
      consoleDist, landingDist, buyUrl: 'https://shop.example/item?id=1&a=2',
    },
    limiters: createLimiters(() => clock),
    cache: new SiteCache(db, 0),
    now: () => new Date(clock),
  }
  const app = createApp(deps)

  /** A browser per test: keeps cookies per host, sends Origin on writes. */
  function browser(ip = '10.0.0.' + Math.floor(Math.random() * 250)) {
    const jar = new Map<string, Map<string, string>>()
    return async (url: string, init: RequestInit & { json?: unknown } = {}) => {
      const { host } = new URL(url)
      const cookies = jar.get(host) ?? new Map()
      const headers = new Headers(init.headers)
      headers.set('host', host)
      headers.set('x-forwarded-for', ip)
      if (init.method && init.method !== 'GET' && !headers.has('origin')) headers.set('origin', 'http://' + host)
      if (cookies.size) headers.set('cookie', [...cookies].map(([k, v]) => `${k}=${v}`).join('; '))
      let body = init.body
      if (init.json !== undefined) {
        body = JSON.stringify(init.json)
        headers.set('content-type', 'application/json')
      }
      const res = await app.request(url, { ...init, headers, body })
      for (const line of res.headers.getSetCookie()) {
        const [pair] = line.split(';')
        const [name, value] = pair!.split('=') as [string, string]
        if (/max-age=0|expires=thu, 01 jan 1970/i.test(line)) cookies.delete(name)
        else cookies.set(name, value)
      }
      jar.set(host, cookies)
      return res
    }
  }

  async function seedToken(status: 'unused' | 'revoked' = 'unused') {
    const token = generateToken()
    await db.query('INSERT INTO tokens (id, token_hash, token_hint, status, batch) VALUES ($1, $2, $3, $4, $5)',
      [randomUUID(), sha256(token), tokenHint(token), status, 'test'])
    return token
  }

  /** Token → login → activate. Returns a logged-in browser. */
  async function activated(subdomain: string) {
    const token = await seedToken()
    const b = browser()
    await b(ADMIN + '/api/auth/login', { method: 'POST', json: { token } })
    const res = await b(ADMIN + '/api/activate', { method: 'POST', json: { orderNo: 'O-' + subdomain, subdomain, agreed: true } })
    if (res.status !== 200) throw new Error('activation failed: ' + (await res.text()))
    return { b, token }
  }

  return { db, deps, app, browser, seedToken, activated, advance: (ms: number) => { clock += ms } }
}

export const ADMIN = 'http://admin.tree.test'
export const site = (sub: string) => `http://${sub}.tree.test`

/** Smallest byte strings that pass the magic-byte checks. */
export const JPEG = () => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8])
export const MP3 = () => new Uint8Array([...Buffer.from('ID3'), 4, 0, 0, 0, 0, 0, 0, ...Array(64).fill(7)])

export function photoForm(thumb = JPEG(), large = JPEG()) {
  const form = new FormData()
  form.set('thumb', new File([thumb], 't.jpg'))
  form.set('large', new File([large], 'l.jpg'))
  return form
}
