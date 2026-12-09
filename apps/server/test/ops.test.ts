import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { hash } from '@node-rs/argon2'
import * as OTPAuth from 'otpauth'
import { totpFor } from '../src/ops'
import { ADMIN, setup, site } from './harness'

async function withAdmin() {
  const t = await setup()
  const secret = new OTPAuth.Secret({ size: 20 }).base32
  await t.db.query('INSERT INTO ops_admins (id, username, password_hash, totp_secret) VALUES ($1, $2, $3, $4)',
    [randomUUID(), 'admin', await hash('correct horse battery'), secret])
  const code = () => totpFor(secret).generate({ timestamp: t.deps.now().getTime() })
  async function signedIn() {
    const b = t.browser()
    await b(ADMIN + '/api/ops/login', { method: 'POST', json: { username: 'admin', password: 'correct horse battery' } })
    const res = await b(ADMIN + '/api/ops/totp', { method: 'POST', json: { code: code() } })
    if (res.status !== 200) throw new Error('ops login failed: ' + (await res.text()))
    t.advance(30_000) // the next sign-in in this test needs a fresh step
    return b
  }
  return { ...t, code, signedIn }
}

describe('ops login', () => {
  it('needs password, then TOTP; a code works once', async () => {
    const t = await withAdmin()
    const b = t.browser()
    expect((await b(ADMIN + '/api/ops/overview')).status).toBe(401)
    expect((await b(ADMIN + '/api/ops/totp', { method: 'POST', json: { code: t.code() } })).status).toBe(401)
    expect((await b(ADMIN + '/api/ops/login', { method: 'POST', json: { username: 'admin', password: 'wrong' } })).status).toBe(401)
    expect(await (await b(ADMIN + '/api/ops/login', { method: 'POST', json: { username: 'admin', password: 'correct horse battery' } })).json())
      .toEqual({ state: 'totp' })
    expect(await (await b(ADMIN + '/api/ops/totp', { method: 'POST', json: { code: '000000' } })).json()).toEqual({ error: 'bad_code' })
    const code = t.code()
    expect(await (await b(ADMIN + '/api/ops/totp', { method: 'POST', json: { code } })).json()).toEqual({ username: 'admin' })
    expect(await (await b(ADMIN + '/api/ops/me')).json()).toEqual({ username: 'admin' })

    // Replay of the same code from another browser fails.
    const other = t.browser()
    await other(ADMIN + '/api/ops/login', { method: 'POST', json: { username: 'admin', password: 'correct horse battery' } })
    expect((await other(ADMIN + '/api/ops/totp', { method: 'POST', json: { code } })).status).toBe(401)

    // A user session is not an ops session, and the ops cookie doesn't open the user console.
    const { b: user } = await t.activated('alice')
    expect((await user(ADMIN + '/api/ops/overview')).status).toBe(401)
    expect((await b(ADMIN + '/api/site')).status).toBe(401)

    await b(ADMIN + '/api/ops/logout', { method: 'POST' })
    expect((await b(ADMIN + '/api/ops/me')).status).toBe(401)
  })

  it('rate-limits attempts per IP', async () => {
    const t = await withAdmin()
    const b = t.browser()
    const statuses = []
    for (let i = 0; i < 6; i++)
      statuses.push((await b(ADMIN + '/api/ops/login', { method: 'POST', json: { username: 'admin', password: 'nope' } })).status)
    expect(statuses).toEqual([401, 401, 401, 401, 401, 429])
  })
})

describe('ops tokens', () => {
  it('generates a CSV batch that can activate, lists and searches', async () => {
    const t = await withAdmin()
    const ops = await t.signedIn()
    const res = await ops(ADMIN + '/api/ops/tokens/batch', { method: 'POST', json: { count: 3, batch: '闲鱼 · 第 1 批' } })
    expect(res.headers.get('content-type')).toContain('text/csv')
    const lines = (await res.text()).replace(/^﻿/, '').trim().split('\n')
    expect(lines).toHaveLength(4)
    const token = lines[1]!.split(',')[0]!
    expect(token).toMatch(/^XMAS-/)

    const user = t.browser()
    expect(await (await user(ADMIN + '/api/auth/login', { method: 'POST', json: { token } })).json()).toEqual({ state: 'activate' })
    await user(ADMIN + '/api/activate', { method: 'POST', json: { orderNo: 'ORD-778899', subdomain: 'alice', agreed: true } })

    const all = await (await ops(ADMIN + '/api/ops/tokens')).json()
    expect(all.counts).toEqual({ all: 3, unused: 2, active: 1, revoked: 0 })
    const byOrder = await (await ops(ADMIN + '/api/ops/tokens?q=778899')).json()
    expect(byOrder.items).toHaveLength(1)
    expect(byOrder.items[0]).toMatchObject({ subdomain: 'alice', status: 'active', resets: 0, hint: token.slice(-4) })
    expect((await (await ops(ADMIN + '/api/ops/tokens?q=' + token.slice(-4).toLowerCase())).json()).items.length).toBeGreaterThan(0)
    expect((await (await ops(ADMIN + '/api/ops/tokens?status=unused')).json()).items).toHaveLength(2)
    expect((await (await ops(ADMIN + '/api/ops/tokens?q=%25')).json()).items).toHaveLength(0)

    const overview = await (await ops(ADMIN + '/api/ops/overview')).json()
    expect(overview).toMatchObject({ tokens: { total: 3, active: 1, unused: 2 }, activatedToday: 1, lastBackup: null, activationOpen: true })
    expect(overview.events[0]).toMatchObject({ kind: 'activate', subdomain: 'alice', orderNo: 'ORD-778899' })
  })

  it('reissues a token: the old one stops working and sessions end', async () => {
    const t = await withAdmin()
    const ops = await t.signedIn()
    const { b: user, token } = await t.activated('alice')
    const [{ items }] = [await (await ops(ADMIN + '/api/ops/tokens?q=alice')).json()]
    const { token: fresh } = await (await ops(ADMIN + `/api/ops/tokens/${items[0].id}/reissue`, { method: 'POST' })).json()
    expect(fresh).toMatch(/^XMAS-/)
    expect((await user(ADMIN + '/api/site')).status).toBe(401)
    const again = t.browser()
    expect((await again(ADMIN + '/api/auth/login', { method: 'POST', json: { token } })).status).toBe(401)
    expect(await (await again(ADMIN + '/api/auth/login', { method: 'POST', json: { token: fresh } })).json()).toEqual({ state: 'ready' })
    const after = await (await ops(ADMIN + '/api/ops/tokens?q=alice')).json()
    expect(after.items.map((i: any) => [i.status, i.replaced, i.resets]).sort())
      .toEqual([['active', false, 1], ['revoked', true, 1]])
  })

  it('revokes an unused token', async () => {
    const t = await withAdmin()
    const ops = await t.signedIn()
    const token = await t.seedToken()
    const { items } = await (await ops(ADMIN + '/api/ops/tokens?status=unused')).json()
    expect((await ops(ADMIN + `/api/ops/tokens/${items[0].id}/revoke`, { method: 'POST' })).status).toBe(200)
    expect((await ops(ADMIN + `/api/ops/tokens/${items[0].id}/revoke`, { method: 'POST' })).status).toBe(409)
    expect(await (await t.browser()(ADMIN + '/api/auth/login', { method: 'POST', json: { token } })).json()).toEqual({ error: 'token_revoked' })
  })
})

describe('ops sites', () => {
  it('takes a site down and restores it; banning signs the user out', async () => {
    const t = await withAdmin()
    const ops = await t.signedIn()
    const { b: user } = await t.activated('alice')
    const { revision, draft } = await (await user(ADMIN + '/api/site')).json()
    await user(ADMIN + '/api/site/draft', { method: 'PUT', json: { config: draft, revision } })
    await user(ADMIN + '/api/site/publish', { method: 'POST', json: {} })
    await t.activated('bob')

    const list = await (await ops(ADMIN + '/api/ops/sites')).json()
    expect(list.items.map((s: any) => [s.subdomain, s.published]).sort()).toEqual([['alice', true], ['bob', false]])
    expect((await (await ops(ADMIN + '/api/ops/sites?status=unpublished')).json()).items).toHaveLength(1)
    const alice = list.items.find((s: any) => s.subdomain === 'alice')
    expect(alice.url).toBe('http://alice.tree.test')

    const visitor = t.browser()
    expect((await visitor(site('alice'))).status).toBe(200)
    await ops(ADMIN + `/api/ops/sites/${alice.id}/takedown`, { method: 'POST' })
    expect((await visitor(site('alice'))).status).toBe(410)
    await ops(ADMIN + `/api/ops/sites/${alice.id}/restore`, { method: 'POST' })
    expect((await visitor(site('alice'))).status).toBe(200)

    await ops(ADMIN + `/api/ops/users/${alice.userId}/ban`, { method: 'POST' })
    expect((await visitor(site('alice'))).status).toBe(410)
    expect((await user(ADMIN + '/api/site')).status).toBe(401)
    const banned = (await (await ops(ADMIN + '/api/ops/sites?status=taken_down')).json()).items[0]
    expect(banned).toMatchObject({ subdomain: 'alice', userBanned: true })
  })
})

describe('static apps', () => {
  it('serves the console SPA with fallback and the landing page with the buy link', async () => {
    const t = await setup()
    const b = t.browser()
    for (const path of ['/', '/login', '/ops/tokens']) {
      const res = await b(ADMIN + path)
      expect([res.status, await res.text()]).toEqual([200, expect.stringContaining('控制台')])
    }
    expect((await b(ADMIN + '/assets/app.js')).headers.get('cache-control')).toContain('immutable')
    expect((await b(ADMIN + '/assets/missing.js')).status).toBe(404)
    expect((await b(ADMIN + '/api/nope')).status).toBe(404)
    const landing = await (await b('http://tree.test/')).text()
    expect(landing).toContain('content="https://shop.example/item?id=1&amp;a=2"')
    expect((await b('http://tree.test/../etc/passwd')).status).toBe(404)
  })
})
