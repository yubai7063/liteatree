import { mkdir, utimes, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { lastBackup } from '../src/ops'
import { scriptHash } from '../src/security'
import { ADMIN, setup, site } from './harness'

const inlineScripts = (html: string) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]!)

/** Every inline script on the page is allowed by the page's CSP, and nothing else inline is. */
function expectScriptsAllowed(res: Response, html: string) {
  const csp = res.headers.get('content-security-policy')!
  const scriptSrc = csp.split('; ').find(d => d.startsWith('script-src '))!
  expect(scriptSrc).not.toContain('unsafe-inline')
  const scripts = inlineScripts(html)
  expect(scripts.length).toBeGreaterThan(0)
  for (const code of scripts) expect(scriptSrc).toContain(scriptHash(code))
}

describe('security headers', () => {
  it('sends the base headers on every host', async () => {
    const t = await setup()
    const b = t.browser()
    for (const url of [ADMIN + '/', ADMIN + '/api/meta', 'http://tree.test/', site('nobody') + '/']) {
      const res = await b(url)
      expect(res.headers.get('content-security-policy'), url).toContain("default-src 'self'")
      expect(res.headers.get('content-security-policy'), url).toContain("frame-ancestors 'self'")
      expect(res.headers.get('x-content-type-options'), url).toBe('nosniff')
      expect(res.headers.get('referrer-policy'), url).toBe('strict-origin-when-cross-origin')
      // The harness runs over http; HSTS only goes out over https.
      expect(res.headers.get('strict-transport-security'), url).toBeNull()
    }
  })

  it('keeps set-cookie intact and single', async () => {
    const t = await setup()
    const token = await t.seedToken()
    const res = await t.app.request(ADMIN + '/api/auth/login', {
      method: 'POST',
      headers: { host: 'admin.tree.test', origin: ADMIN, 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    })
    expect(res.status).toBe(200)
    expect(res.headers.getSetCookie()).toHaveLength(1)
  })

  it('allows the published page’s config script by hash', async () => {
    const t = await setup()
    const { b } = await t.activated('alice')
    const { draft: config, revision } = await (await b(ADMIN + '/api/site')).json()
    config.text.message = '</script><script>alert(1)</script>'
    await b(ADMIN + '/api/site/draft', { method: 'PUT', json: { config, revision } })
    await b(ADMIN + '/api/site/publish', { method: 'POST', json: {} })
    const res = await t.browser()(site('alice') + '/')
    const html = await res.text()
    expect(res.status).toBe(200)
    expect(inlineScripts(html)).toHaveLength(1)
    expectScriptsAllowed(res, html)
  })

  it('allows the status pages’ scripts by hash', async () => {
    const t = await setup()
    const missing = await t.browser()(site('nobody') + '/')
    expectScriptsAllowed(missing, await missing.text())

    const { b } = await t.activated('alice')
    await b(ADMIN + '/api/site/publish', { method: 'POST', json: {} })
    await b(ADMIN + '/api/site/password', { method: 'PUT', json: { password: 'abcd1234' } })
    const ask = await t.browser()(site('alice') + '/')
    expect(ask.status).toBe(401)
    expectScriptsAllowed(ask, await ask.text())
  })
})

describe('backup status', () => {
  it('reports the newest finished dump and ignores everything else', async () => {
    const t = await setup()
    const dir = t.deps.env.backupDir
    expect(await lastBackup(dir)).toBeNull()
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 'tree-20261214-0400.dump'), 'x')
    await writeFile(join(dir, 'tree-20261215-0400.dump'), 'x')
    await writeFile(join(dir, 'tree-20261216-0400.dump.tmp'), 'x')
    await utimes(join(dir, 'tree-20261214-0400.dump'), new Date('2026-12-14T20:00:00Z'), new Date('2026-12-14T20:00:00Z'))
    await utimes(join(dir, 'tree-20261215-0400.dump'), new Date('2026-12-15T20:00:00Z'), new Date('2026-12-15T20:00:00Z'))
    expect(await lastBackup(dir)).toBe('2026-12-15T20:00:00.000Z')
  })
})
