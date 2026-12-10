import { describe, expect, it } from 'vitest'
import { classifyHost } from '../src/app'
import { normalizeToken } from '../src/crypto'
import { activationOpen, readSettings, writeSetting } from '../src/settings'
import { ADMIN, setup } from './harness'

describe('classifyHost', () => {
  it.each([
    ['tree.test', { kind: 'apex' }], ['www.tree.test', { kind: 'apex' }], ['admin.tree.test', { kind: 'admin' }],
    ['alice.tree.test', { kind: 'site', sub: 'alice' }], ['a.b.tree.test', null], ['evil.com', null], ['xtree.test', null],
  ])('%s', (host, expected) => expect(classifyHost(host, 'tree.test')).toEqual(expected))
})

describe('normalizeToken', () => {
  it('accepts lowercase, spaces and a missing prefix', () => {
    expect(normalizeToken('xmas-7kq3 m9td 2hxr v5pw')).toBe('XMAS-7KQ3-M9TD-2HXR-V5PW')
    expect(normalizeToken('7KQ3M9TD2HXRV5PW')).toBe('XMAS-7KQ3-M9TD-2HXR-V5PW')
  })
  it('rejects ambiguous letters and wrong length', () => {
    expect(normalizeToken('XMAS-0KQ3-M9TD-2HXR-V5PW')).toBeNull()
    expect(normalizeToken('XMAS-7KQ3-M9TD-2HXR')).toBeNull()
  })
})

describe('login and activation', () => {
  it('walks an unused token through activation into a session', async () => {
    const t = await setup()
    const token = await t.seedToken()
    const b = t.browser()
    expect(await (await b(ADMIN + '/api/site')).json()).toEqual({ error: 'unauthorized' })

    const login = await b(ADMIN + '/api/auth/login', { method: 'POST', json: { token: token.toLowerCase() } })
    expect(await login.json()).toEqual({ state: 'activate' })
    expect(await (await b(ADMIN + '/api/subdomains/alice')).json()).toEqual({ available: true })

    const res = await b(ADMIN + '/api/activate', { method: 'POST', json: { orderNo: ' 2026121488301245 ', subdomain: 'alice', agreed: true } })
    expect(await res.json()).toEqual({ state: 'ready' })
    const site = await (await b(ADMIN + '/api/site')).json()
    expect(site).toMatchObject({ subdomain: 'alice', url: 'http://alice.tree.test', published: null, revision: 1 })
    expect(site.draft.theme).toBe('aurora-peaks')
    const [user] = await t.db.query('SELECT order_no FROM users')
    expect(user!.order_no).toBe('2026121488301245')

    // The same token now logs straight in.
    const again = t.browser()
    expect(await (await again(ADMIN + '/api/auth/login', { method: 'POST', json: { token } })).json()).toEqual({ state: 'ready' })
  })

  it('reports wrong and revoked tokens', async () => {
    const t = await setup()
    const b = t.browser()
    const wrong = await b(ADMIN + '/api/auth/login', { method: 'POST', json: { token: 'XMAS-2222-2222-2222-2222' } })
    expect([wrong.status, await wrong.json()]).toEqual([401, { error: 'token_invalid' }])
    const revoked = await b(ADMIN + '/api/auth/login', { method: 'POST', json: { token: await t.seedToken('revoked') } })
    expect([revoked.status, await revoked.json()]).toEqual([401, { error: 'token_revoked' }])
  })

  it('rate-limits login per IP at 10 a minute', async () => {
    const t = await setup()
    const b = t.browser('10.9.9.9')
    const statuses = []
    for (let i = 0; i < 11; i++)
      statuses.push((await b(ADMIN + '/api/auth/login', { method: 'POST', json: { token: 'nope' } })).status)
    expect(statuses.slice(0, 10).every(s => s === 401)).toBe(true)
    expect(statuses[10]).toBe(429)
    t.advance(61_000)
    expect((await b(ADMIN + '/api/auth/login', { method: 'POST', json: { token: 'nope' } })).status).toBe(401)
  })

  it('closes activation by switch or 7 days before shutdown, but still lets active tokens in', async () => {
    const t = await setup()
    const { token } = await t.activated('alice')
    await writeSetting(t.db, 'shutdownAt', '2026-12-26')
    const res = await t.browser()(ADMIN + '/api/auth/login', { method: 'POST', json: { token: await t.seedToken() } })
    expect([res.status, await res.json()]).toEqual([403, { error: 'activation_closed' }])
    expect((await t.browser()(ADMIN + '/api/auth/login', { method: 'POST', json: { token } })).status).toBe(200)
    expect(await (await t.browser()(ADMIN + '/api/meta')).json()).toMatchObject({ activationOpen: false, shutdownAt: '2026-12-26', buyUrl: 'https://shop.example/item?id=1&a=2' })
  })

  it('defaults to the production dates; activation closes 2027-02-21 08:00 Beijing time', async () => {
    const t = await setup()
    const settings = await readSettings(t.db)
    expect(settings).toMatchObject({ shutdownAt: '2027-02-28', noticeFrom: '2027-01-01' })
    expect(activationOpen(settings, new Date('2027-02-21T07:59:59+08:00'))).toBe(true)
    expect(activationOpen(settings, new Date('2027-02-21T08:00:00+08:00'))).toBe(false)
  })

  it('checks subdomains: format, reserved, sensitive, held, taken', async () => {
    const t = await setup()
    await t.activated('alice')
    await writeSetting(t.db, 'sensitiveWords', ['badword'])
    await t.db.query(`INSERT INTO subdomain_holds VALUES ('released', now())`)
    const b = t.browser()
    await b(ADMIN + '/api/auth/login', { method: 'POST', json: { token: await t.seedToken() } })
    const reason = async (name: string) => (await (await b(ADMIN + '/api/subdomains/' + name)).json()).reason
    expect(await reason('-x')).toBe('format')
    expect(await reason('admin')).toBe('reserved')
    expect(await reason('my-badword')).toBe('blocked')
    expect(await reason('released')).toBe('blocked')
    expect(await reason('alice')).toBe('taken')

    const res = await b(ADMIN + '/api/activate', { method: 'POST', json: { orderNo: '1', subdomain: 'alice', agreed: true } })
    expect([res.status, await res.json()]).toEqual([409, { error: 'subdomain_unavailable', reason: 'taken' }])
  })

  it('requires the activation cookie, an order number and consent', async () => {
    const t = await setup()
    const b = t.browser()
    expect((await b(ADMIN + '/api/activate', { method: 'POST', json: { orderNo: '1', subdomain: 'bob', agreed: true } })).status).toBe(401)
    expect((await b(ADMIN + '/api/subdomains/bob')).status).toBe(401)
    await b(ADMIN + '/api/auth/login', { method: 'POST', json: { token: await t.seedToken() } })
    expect(await (await b(ADMIN + '/api/activate', { method: 'POST', json: { orderNo: '', subdomain: 'bob', agreed: true } })).json())
      .toEqual({ error: 'invalid_order_no' })
    expect(await (await b(ADMIN + '/api/activate', { method: 'POST', json: { orderNo: '1', subdomain: 'bob' } })).json())
      .toEqual({ error: 'not_agreed' })
    t.advance(31 * 60_000)
    expect(await (await b(ADMIN + '/api/activate', { method: 'POST', json: { orderNo: '1', subdomain: 'bob', agreed: true } })).json())
      .toEqual({ error: 'activation_expired' })
  })

  it('rejects cross-origin writes', async () => {
    const t = await setup()
    const res = await t.browser()(ADMIN + '/api/auth/login', { method: 'POST', json: { token: 'x' }, headers: { origin: 'http://evil.test' } })
    expect([res.status, await res.json()]).toEqual([403, { error: 'bad_origin' }])
  })

  it('reset-token revokes the old token and signs out other sessions', async () => {
    const t = await setup()
    const { b, token } = await t.activated('alice')
    const other = t.browser()
    await other(ADMIN + '/api/auth/login', { method: 'POST', json: { token } })
    expect((await other(ADMIN + '/api/site')).status).toBe(200)

    const { token: fresh } = await (await b(ADMIN + '/api/auth/reset-token', { method: 'POST' })).json()
    expect(fresh).toMatch(/^XMAS-(\w{4}-){3}\w{4}$/)
    expect((await b(ADMIN + '/api/site')).status).toBe(200)
    expect((await other(ADMIN + '/api/site')).status).toBe(401)
    expect(await (await t.browser()(ADMIN + '/api/auth/login', { method: 'POST', json: { token } })).json()).toEqual({ error: 'token_revoked' })
    expect(await (await t.browser()(ADMIN + '/api/auth/login', { method: 'POST', json: { token: fresh } })).json()).toEqual({ state: 'ready' })
    const tokens = await t.db.query('SELECT status, replaced_by FROM tokens ORDER BY created_at')
    expect(tokens.filter(r => r.status === 'revoked' && r.replaced_by)).toHaveLength(1)

    await b(ADMIN + '/api/auth/logout', { method: 'POST' })
    expect((await b(ADMIN + '/api/site')).status).toBe(401)
  })
})
