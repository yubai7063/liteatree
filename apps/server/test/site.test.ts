import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { cleanup } from '../src/media'
import { writeSetting } from '../src/settings'
import { migrate } from '../src/db'
import { ADMIN, JPEG, MP3, photoForm, setup, site } from './harness'

async function draft(b: ReturnType<Awaited<ReturnType<typeof setup>>['browser']>) {
  return (await (await b(ADMIN + '/api/site')).json()) as { draft: any; revision: number }
}

describe('draft and publish', () => {
  it('saves with optimistic revision and validates the config', async () => {
    const t = await setup()
    const { b } = await t.activated('alice')
    const { draft: config, revision } = await draft(b)
    config.text.name = '小雨'
    const saved = await b(ADMIN + '/api/site/draft', { method: 'PUT', json: { config, revision } })
    expect(await saved.json()).toMatchObject({ revision: revision + 1, config: { text: { name: '小雨' } } })

    const stale = await b(ADMIN + '/api/site/draft', { method: 'PUT', json: { config, revision } })
    expect([stale.status, await stale.json()]).toEqual([409, { error: 'draft_conflict', revision: revision + 1 }])

    config.tree.particles = 5
    const bad = await b(ADMIN + '/api/site/draft', { method: 'PUT', json: { config, revision: revision + 1 } })
    expect(bad.status).toBe(400)
    expect((await bad.json()).error).toBe('invalid_config')
  })

  it('refuses assets that are not the user’s own', async () => {
    const t = await setup()
    const { b: alice } = await t.activated('alice')
    const { b: bob } = await t.activated('bob')
    const { assetId } = await (await alice(ADMIN + '/api/media/photo', { method: 'POST', body: photoForm() })).json()
    const { draft: config, revision } = await draft(bob)
    config.gallery.photos = [{ assetId, caption: '' }]
    const res = await bob(ADMIN + '/api/site/draft', { method: 'PUT', json: { config, revision } })
    expect(await res.json()).toEqual({ error: 'unknown_asset', assetIds: [assetId] })
  })

  it('serves missing, draft, live and taken-down states on the subdomain', async () => {
    const t = await setup()
    const visitor = t.browser()
    const missing = await visitor(site('nobody'))
    expect(missing.status).toBe(404)
    expect(await missing.text()).toContain('nobody.tree.test')

    const { b } = await t.activated('alice')
    const unpublished = await visitor(site('alice'))
    expect([unpublished.status, (await unpublished.text()).includes('这棵树还在装扮中')]).toEqual([404, true])

    const { draft: config, revision } = await draft(b)
    config.text.pageTitle = '给小雨</title><script>alert(1)</script>'
    await b(ADMIN + '/api/site/draft', { method: 'PUT', json: { config, revision } })
    expect((await b(ADMIN + '/api/site/publish', { method: 'POST', json: { revision: revision + 1 } })).status).toBe(200)

    const live = await visitor(site('alice'))
    const html = await live.text()
    expect(live.status).toBe(200)
    expect(html).toContain('<title>给小雨&lt;/title&gt;&lt;script&gt;alert(1)&lt;/script&gt;</title>')
    const injected = html.match(/window\.__TREE__=(.*?)<\/script>/)![1]!
    expect(injected).not.toContain('</')
    expect(JSON.parse(injected).text.pageTitle).toBe(config.text.pageTitle)
    expect((await visitor(site('alice') + '/_v/assets/main.js')).status).toBe(200)

    await t.db.query(`UPDATE sites SET status = 'taken_down'`)
    t.deps.cache.invalidate('alice')
    const down = await visitor(site('alice'))
    expect([down.status, (await down.text()).includes('这个页面已下线')]).toEqual([410, true])
  })

  it('keeps editing separate from the live page until publish', async () => {
    const t = await setup()
    const { b } = await t.activated('alice')
    let { draft: config, revision } = await draft(b)
    await b(ADMIN + '/api/site/publish', { method: 'POST', json: {} })
    config.text.name = '新名字'
    await b(ADMIN + '/api/site/draft', { method: 'PUT', json: { config, revision } })
    const res = await (await t.browser()(site('alice'))).text()
    expect(res).not.toContain('新名字')
    const state = await (await b(ADMIN + '/api/site')).json()
    expect(state.draft.text.name).toBe('新名字')
    expect(state.published.text.name).not.toBe('新名字')
  })

  it('blocks publishing on a sensitive word and logs it, without revealing the word', async () => {
    const t = await setup()
    const { b } = await t.activated('alice')
    await writeSetting(t.db, 'sensitiveWords', ['badword'])
    const { draft: config, revision } = await draft(b)
    config.text.message = '这是 Bad Word'
    await b(ADMIN + '/api/site/draft', { method: 'PUT', json: { config, revision } })
    const res = await b(ADMIN + '/api/site/publish', { method: 'POST', json: {} })
    expect([res.status, await res.json()]).toEqual([422, { error: 'sensitive_words', fields: ['text.message'] }])
    expect((await t.browser()(site('alice'))).status).toBe(404)
    const events = await t.db.query(`SELECT kind FROM events ORDER BY id`)
    expect(events.map(e => e.kind)).toEqual(['activate', 'sensitive_block'])
  })
})

describe('access password', () => {
  it('locks the page and its media, unlocks with a per-site cookie, and rotates on change', async () => {
    const t = await setup()
    const { b } = await t.activated('alice')
    const { assetId } = await (await b(ADMIN + '/api/media/photo', { method: 'POST', body: photoForm() })).json()
    const { draft: config, revision } = await draft(b)
    config.gallery.photos = [{ assetId, caption: '' }]
    await b(ADMIN + '/api/site/draft', { method: 'PUT', json: { config, revision } })
    await b(ADMIN + '/api/site/publish', { method: 'POST', json: {} })
    expect((await b(ADMIN + '/api/site/password', { method: 'PUT', json: { password: 'abc' } })).status).toBe(400)
    expect(await (await b(ADMIN + '/api/site/password', { method: 'PUT', json: { password: 'xiaoyu1224' } })).json())
      .toEqual({ hasPassword: true })

    const visitor = t.browser()
    const locked = await visitor(site('alice'))
    expect([locked.status, (await locked.text()).includes('这是一份带锁的礼物')]).toEqual([401, true])
    expect((await visitor(site('alice') + `/media/${assetId}/thumb`)).status).toBe(404)

    const form = (password: string) => ({ method: 'POST', body: new URLSearchParams({ password }) })
    const wrong = await visitor(site('alice') + '/_/unlock', form('nope'))
    expect([wrong.status, (await wrong.text()).includes('密码不对')]).toEqual([401, true])
    const ok = await visitor(site('alice') + '/_/unlock', form('xiaoyu1224'))
    expect([ok.status, ok.headers.get('location')]).toEqual([303, '/'])
    expect(ok.headers.get('set-cookie')).not.toMatch(/domain=/i)
    expect((await visitor(site('alice'))).status).toBe(200)
    expect((await visitor(site('alice') + `/media/${assetId}/thumb`)).status).toBe(200)

    await b(ADMIN + '/api/site/password', { method: 'PUT', json: { password: 'changed!' } })
    expect((await visitor(site('alice'))).status).toBe(401)
    await b(ADMIN + '/api/site/password', { method: 'PUT', json: { password: null } })
    expect((await t.browser()(site('alice'))).status).toBe(200)
  })

  it('rate-limits password attempts per IP and subdomain', async () => {
    const t = await setup()
    const { b } = await t.activated('alice')
    await b(ADMIN + '/api/site/publish', { method: 'POST', json: {} })
    await b(ADMIN + '/api/site/password', { method: 'PUT', json: { password: 'secret' } })
    const visitor = t.browser('10.1.1.1')
    let last = 0
    for (let i = 0; i < 6; i++)
      last = (await visitor(site('alice') + '/_/unlock', { method: 'POST', body: new URLSearchParams({ password: 'x' }) })).status
    expect(last).toBe(429)
  })
})

describe('media', () => {
  it('uploads, counts toward storage, and checks magic bytes', async () => {
    const t = await setup()
    const { b } = await t.activated('alice')
    const photo = await (await b(ADMIN + '/api/media/photo', { method: 'POST', body: photoForm() })).json()
    expect(photo.bytes).toBe(JPEG().length * 2)
    const audioForm = new FormData()
    audioForm.set('file', new File([MP3()], 'song.mp3'))
    const audio = await (await b(ADMIN + '/api/media/audio', { method: 'POST', body: audioForm })).json()
    expect((await (await b(ADMIN + '/api/site')).json()).storage).toMatchObject({ photos: photo.bytes, audio: audio.bytes })

    const fake = await b(ADMIN + '/api/media/photo', { method: 'POST', body: photoForm(new Uint8Array([0x89, 0x50, 0x4e, 0x47])) })
    expect([fake.status, await fake.json()]).toEqual([415, { error: 'unsupported_type' }])
    const svg = new FormData()
    svg.set('file', new File(['<svg/>'], 'x.mp3'))
    expect((await b(ADMIN + '/api/media/audio', { method: 'POST', body: svg })).status).toBe(415)
  })

  it('enforces the 1 GB quota', async () => {
    const t = await setup()
    const { b } = await t.activated('alice')
    const [{ id }] = (await t.db.query(`SELECT user_id AS id FROM sites`)) as [{ id: string }]
    await t.db.query(`INSERT INTO assets (id, user_id, kind, bytes, paths) VALUES (gen_random_uuid(), $1, 'audio', $2, '{}')`,
      [id, 1024 ** 3 - 10])
    const res = await b(ADMIN + '/api/media/photo', { method: 'POST', body: photoForm() })
    expect([res.status, (await res.json()).error]).toEqual([413, 'quota_exceeded'])
  })

  it('serves owners everything, visitors only published files, with Range', async () => {
    const t = await setup()
    const { b } = await t.activated('alice')
    const { b: bob } = await t.activated('bob')
    const { assetId } = await (await b(ADMIN + '/api/media/photo', { method: 'POST', body: photoForm() })).json()
    expect((await b(ADMIN + `/media/${assetId}/thumb`)).status).toBe(200)
    expect((await bob(ADMIN + `/media/${assetId}/thumb`)).status).toBe(404)
    expect((await t.browser()(ADMIN + `/media/${assetId}/thumb`)).status).toBe(401)
    await b(ADMIN + '/api/site/publish', { method: 'POST', json: {} })
    expect((await t.browser()(site('alice') + `/media/${assetId}/thumb`)).status).toBe(404)

    const { draft: config, revision } = await draft(b)
    config.gallery.photos = [{ assetId, caption: '' }]
    await b(ADMIN + '/api/site/draft', { method: 'PUT', json: { config, revision } })
    await b(ADMIN + '/api/site/publish', { method: 'POST', json: {} })
    const visitor = t.browser()
    expect((await visitor(site('alice') + `/media/${assetId}/thumb`)).headers.get('content-type')).toBe('image/jpeg')
    expect((await visitor(site('bob') + `/media/${assetId}/thumb`)).status).toBe(404)
    expect((await visitor(site('alice') + `/media/${assetId}/audio`)).status).toBe(404)
    const part = await visitor(site('alice') + `/media/${assetId}/large`, { headers: { range: 'bytes=0-3' } })
    expect([part.status, part.headers.get('content-range'), Buffer.from(await part.arrayBuffer()).toString('hex')])
      .toEqual([206, `bytes 0-3/${JPEG().length}`, 'ffd8ffe0'])
  })

  it('deletes only unreferenced assets, and cleanup sweeps day-old orphans', async () => {
    const t = await setup()
    const { b } = await t.activated('alice')
    const used = (await (await b(ADMIN + '/api/media/photo', { method: 'POST', body: photoForm() })).json()).assetId
    const orphan = (await (await b(ADMIN + '/api/media/photo', { method: 'POST', body: photoForm() })).json()).assetId
    const fresh = (await (await b(ADMIN + '/api/media/photo', { method: 'POST', body: photoForm() })).json()).assetId
    const { draft: config, revision } = await draft(b)
    config.gallery.photos = [{ assetId: used, caption: '' }]
    await b(ADMIN + '/api/site/draft', { method: 'PUT', json: { config, revision } })
    const inUse = await b(ADMIN + `/api/media/${used}`, { method: 'DELETE' })
    expect([inUse.status, await inUse.json()]).toEqual([409, { error: 'asset_in_use' }])
    expect((await b(ADMIN + `/api/media/${fresh}`, { method: 'DELETE' })).status).toBe(200)

    const [{ paths }] = (await t.db.query(`SELECT paths FROM assets WHERE id = $1`, [orphan])) as [{ paths: { thumb: string } }]
    const file = join(t.deps.env.mediaDir, paths.thumb)
    expect(existsSync(file)).toBe(true)
    expect(await cleanup(t.deps)).toEqual({ orphans: 0 })
    await t.db.query(`UPDATE assets SET created_at = now() - interval '25 hours'`)
    expect(await cleanup(t.deps)).toEqual({ orphans: 1 })
    expect(existsSync(file)).toBe(false)
    expect((await t.db.query(`SELECT id FROM assets`)).map(r => r.id)).toEqual([used])
  })
})

describe('config version 1 data', () => {
  it('the sky-layers data migration upgrades stored drafts and published versions', async () => {
    const t = await setup()
    const { b } = await t.activated('alice')
    const { draft: config, revision } = await draft(b)
    await b(ADMIN + '/api/site/publish', { method: 'POST', json: { revision } })
    const v1 = { ...config, version: 1, theme: 'starry-night',
      sky: { type: 'starfield', colors: ['#0e1a33', '#02030a', '#1b2c55', '#3a5a9a', '#3b2a70', '#d6e4ff'], starDensity: 0.9 } }
    await t.db.query('UPDATE sites SET draft_config = $1', [JSON.stringify(v1)])
    await t.db.query('UPDATE site_versions SET config = $1', [JSON.stringify(v1)])
    await t.db.query(`DELETE FROM schema_migrations WHERE name = '003_sky_layers.data'`)
    expect(await migrate(t.db)).toEqual(['003_sky_layers.data'])
    const { draft: upgraded, published } = await (await b(ADMIN + '/api/site')).json()
    expect(published).toEqual(upgraded)
    expect(upgraded.version).toBe(2)
    expect(upgraded.sky.milkyWay).toMatchObject({ enabled: true, colors: ['#1b2c55', '#3a5a9a', '#3b2a70'] })
    expect(upgraded.sky.stars).toMatchObject({ density: 0.56, color: '#d6e4ff' })
    expect(upgraded.sky.type).toBeUndefined()
  })

  it('accepts a version 1 draft from an old console tab', async () => {
    const t = await setup()
    const { b } = await t.activated('alice')
    const { draft: config, revision } = await draft(b)
    const res = await b(ADMIN + '/api/site/draft', { method: 'PUT', json: { revision,
      config: { ...config, version: 1, sky: { type: 'gradient', colors: ['#3a2a4a', '#0c0b22', '#b8604a', '#e08a5c', '#6a3a7a', '#ffe0c0'], starDensity: 0.3 } } } })
    expect(res.status).toBe(200)
    expect((await res.json()).config.sky.glow).toMatchObject({ enabled: true, colors: ['#b8604a', '#e08a5c', '#6a3a7a'] })
  })
})
