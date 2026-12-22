import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app'
import { loadEnv } from '../src/env'
import { LocalStore } from '../src/store'

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00])
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x10, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50])
const MP3 = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00])

describe('single-tree local server', () => {
  let root: string
  let dataDir: string
  let viewerDist: string
  let store: LocalStore
  let app: ReturnType<typeof createApp>

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'tree-local-'))
    dataDir = join(root, 'data')
    viewerDist = join(root, 'dist')
    store = new LocalStore(dataDir)
    const secret = await store.init()
    const env = loadEnv({ DATA_DIR: dataDir, VIEWER_DIST: viewerDist, PORT: '8787' })
    const fs = await import('node:fs/promises')
    await fs.mkdir(viewerDist, { recursive: true })
    await fs.writeFile(join(viewerDist, 'index.html'), '<!doctype html><html><head><title>Tree</title></head><body></body></html>')
    app = createApp({ env, store, secret })
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('serves unlocked tree and supports config & media CRUD when password is empty', async () => {
    const html = await (await app.request('/')).text()
    expect(html).toContain('window.__TREE_BOOT__={"locked":false')
    expect(html).toContain('window.__TREE__=')

    // Update config (including effects.lite)
    const putRes = await app.request('/api/config', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: { pageTitle: 'My Local Tree' }, effects: { lite: true } }),
    })
    expect(putRes.status).toBe(200)
    const { config } = (await putRes.json()) as { config: any }
    expect(config.text.pageTitle).toBe('My Local Tree')
    expect(config.effects.lite).toBe(true)

    // Upload WebP photo
    const photoForm = new FormData()
    photoForm.append('thumb', new File([WEBP], 'thumb.webp', { type: 'image/webp' }))
    photoForm.append('large', new File([JPEG], 'large.jpg', { type: 'image/jpeg' }))
    const photoRes = await app.request('/api/media/photo', { method: 'POST', body: photoForm })
    expect(photoRes.status).toBe(200)
    const { assetId } = (await photoRes.json()) as { assetId: string }

    const thumbRes = await app.request(`/media/${assetId}/thumb`)
    expect(thumbRes.status).toBe(200)
    expect(thumbRes.headers.get('content-type')).toBe('image/webp')

    // Upload MP3 audio
    const audioForm = new FormData()
    audioForm.append('file', new File([MP3], 'song.mp3', { type: 'audio/mpeg' }))
    const audioRes = await app.request('/api/media/audio', { method: 'POST', body: audioForm })
    expect(audioRes.status).toBe(200)
    const { assetId: audioId } = (await audioRes.json()) as { assetId: string }
    expect((await app.request(`/media/${audioId}/audio`)).status).toBe(200)

    // Delete media removes files immediately
    expect((await app.request(`/api/media/${assetId}`, { method: 'DELETE' })).status).toBe(200)
    expect((await app.request(`/media/${assetId}/thumb`)).status).toBe(404)
  })

  it('enforces site.json password with hot-reload and invalidates old cookies on password change', async () => {
    await writeFile(store.sitePath, JSON.stringify({ password: 'snow-2026' }), 'utf8')

    // Locked index does not leak full config
    const lockedHtml = await (await app.request('/')).text()
    expect(lockedHtml).toContain('window.__TREE_BOOT__={"locked":true')
    expect(lockedHtml).not.toContain('window.__TREE__=')

    // Protected endpoints return 401
    expect((await app.request('/api/config')).status).toBe(401)
    expect((await app.request('/api/config', { method: 'PUT', body: '{}' })).status).toBe(401)

    // Wrong password rejected
    const badRes = await app.request('/api/unlock', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'wrong' }),
    })
    expect(badRes.status).toBe(401)

    // Correct password unlocks and sets Secure cookie when behind HTTPS reverse proxy
    const okRes = await app.request('/api/unlock', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-proto': 'https' },
      body: JSON.stringify({ password: 'snow-2026' }),
    })
    expect(okRes.status).toBe(200)
    const setCookieHeader = okRes.headers.get('set-cookie') ?? ''
    expect(setCookieHeader).toContain('tree_unlock=')
    expect(setCookieHeader).toContain('HttpOnly')
    expect(setCookieHeader).toContain('Secure')
    expect(setCookieHeader).not.toContain('Max-Age=')

    const cookiePair = setCookieHeader.split(';')[0]!
    expect((await app.request('/api/config', { headers: { cookie: cookiePair } })).status).toBe(200)

    // Reopening the page always asks for the password again and clears the cookie
    const reopenRes = await app.request('/', { headers: { cookie: cookiePair } })
    expect(await reopenRes.text()).toContain('window.__TREE_BOOT__={"locked":true')
    expect(reopenRes.headers.get('set-cookie') ?? '').toContain('Max-Age=0')

    // Hot-change password in site.json: old cookie immediately stops working
    await writeFile(store.sitePath, JSON.stringify({ password: 'new-pass' }), 'utf8')
    expect((await app.request('/api/config', { headers: { cookie: cookiePair } })).status).toBe(401)
  })

  it('supports dual passwords: admin gets full edit access, guest can only view and upload photos', async () => {
    await writeFile(
      store.sitePath,
      JSON.stringify({ adminPassword: 'admin-secret', guestPassword: 'guest-secret' }),
      'utf8',
    )

    // Guest unlocks
    const guestUnlock = await app.request('/api/unlock', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'guest-secret' }),
    })
    expect(guestUnlock.status).toBe(200)
    const guestBody = (await guestUnlock.json()) as { ok: boolean; canEdit: boolean }
    expect(guestBody.canEdit).toBe(false)
    const guestCookie = (guestUnlock.headers.get('set-cookie') ?? '').split(';')[0]!

    // Guest /api/config marks canEdit: false, while reopening / still prompts for password
    const guestConfig = (await (await app.request('/api/config', { headers: { cookie: guestCookie } })).json()) as { canEdit: boolean }
    expect(guestConfig.canEdit).toBe(false)
    const guestHtml = await (await app.request('/', { headers: { cookie: guestCookie } })).text()
    expect(guestHtml).toContain('"locked":true,"canEdit":false')

    // Guest cannot edit config, upload audio, or delete media
    expect(
      (await app.request('/api/config', {
        method: 'PUT',
        headers: { 'content-type': 'application/json', cookie: guestCookie },
        body: JSON.stringify({ text: { pageTitle: 'Hacked' } }),
      })).status,
    ).toBe(403)

    const audioForm = new FormData()
    audioForm.append('file', new File([MP3], 'song.mp3', { type: 'audio/mpeg' }))
    expect((await app.request('/api/media/audio', { method: 'POST', headers: { cookie: guestCookie }, body: audioForm })).status).toBe(403)

    // Guest CAN upload a photo and append it to the gallery
    const photoForm = new FormData()
    photoForm.append('thumb', new File([WEBP], 'thumb.webp', { type: 'image/webp' }))
    photoForm.append('large', new File([JPEG], 'large.jpg', { type: 'image/jpeg' }))
    const photoRes = await app.request('/api/media/photo', { method: 'POST', headers: { cookie: guestCookie }, body: photoForm })
    expect(photoRes.status).toBe(200)
    const { assetId } = (await photoRes.json()) as { assetId: string }

    const appendRes = await app.request('/api/photos', {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: guestCookie },
      body: JSON.stringify({ assetId, caption: 'Guest memory' }),
    })
    expect(appendRes.status).toBe(200)
    const appended = (await appendRes.json()) as { config: any }
    expect(appended.config.gallery.photos).toEqual([{ assetId, caption: 'Guest memory' }])

    // Guest cannot delete that photo
    expect((await app.request(`/api/media/${assetId}`, { method: 'DELETE', headers: { cookie: guestCookie } })).status).toBe(403)

    // Admin unlocks and gets full access
    const adminUnlock = await app.request('/api/unlock', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: 'admin-secret' }),
    })
    expect(adminUnlock.status).toBe(200)
    const adminBody = (await adminUnlock.json()) as { ok: boolean; canEdit: boolean }
    expect(adminBody.canEdit).toBe(true)
    const adminCookie = (adminUnlock.headers.get('set-cookie') ?? '').split(';')[0]!

    expect(
      (await app.request('/api/config', {
        method: 'PUT',
        headers: { 'content-type': 'application/json', cookie: adminCookie },
        body: JSON.stringify({ text: { pageTitle: 'Admin Tree' } }),
      })).status,
    ).toBe(200)
    expect((await app.request(`/api/media/${assetId}`, { method: 'DELETE', headers: { cookie: adminCookie } })).status).toBe(200)

    // Guest cannot access or mutate configuration presets
    expect((await app.request('/api/presets', { headers: { cookie: guestCookie } })).status).toBe(403)
    expect(
      (await app.request('/api/presets', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie: guestCookie },
        body: JSON.stringify({ name: 'Guest Preset' }),
      })).status,
    ).toBe(403)
  })

  it('supports saving, listing, applying, and deleting named configuration presets', async () => {
    // Initially empty
    const emptyRes = await app.request('/api/presets')
    expect(emptyRes.status).toBe(200)
    expect(((await emptyRes.json()) as { presets: unknown[] }).presets).toEqual([])

    // Reject empty preset name
    const badNameRes = await app.request('/api/presets', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '   ' }),
    })
    expect(badNameRes.status).toBe(400)
    expect(((await badNameRes.json()) as { error: string }).error).toBe('invalid_preset_name')

    // Save preset A with explicit config
    const saveARes = await app.request('/api/presets', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: '极光方案',
        config: { theme: 'aurora-peaks', text: { pageTitle: 'Aurora Night' } },
      }),
    })
    expect(saveARes.status).toBe(201)
    const saveABody = (await saveARes.json()) as { preset: { id: string; name: string; config: any }; presets: any[] }
    expect(saveABody.preset.name).toBe('极光方案')
    expect(saveABody.preset.config.text.pageTitle).toBe('Aurora Night')
    expect(saveABody.presets).toHaveLength(1)

    // Update current active config and save preset B (using active config on disk)
    await app.request('/api/config', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ theme: 'golden-candle', text: { pageTitle: 'Golden Eve' } }),
    })
    const saveBRes = await app.request('/api/presets', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '暖金方案' }),
    })
    expect(saveBRes.status).toBe(201)
    const saveBBody = (await saveBRes.json()) as { preset: { id: string; name: string; config: any }; presets: any[] }
    expect(saveBBody.preset.config.theme).toBe('golden-candle')
    expect(saveBBody.preset.config.text.pageTitle).toBe('Golden Eve')
    expect(saveBBody.presets).toHaveLength(2)

    // Apply preset A and verify active config switches back to Aurora Night
    const applyRes = await app.request(`/api/presets/${saveABody.preset.id}/apply`, { method: 'POST' })
    expect(applyRes.status).toBe(200)
    const applyBody = (await applyRes.json()) as { config: any; preset: { id: string } }
    expect(applyBody.preset.id).toBe(saveABody.preset.id)
    expect(applyBody.config.theme).toBe('aurora-peaks')
    expect(applyBody.config.text.pageTitle).toBe('Aurora Night')

    const activeConfig = ((await (await app.request('/api/config')).json()) as { config: any }).config
    expect(activeConfig.theme).toBe('aurora-peaks')
    expect(activeConfig.text.pageTitle).toBe('Aurora Night')

    // Delete preset A and verify only preset B remains
    const delRes = await app.request(`/api/presets/${saveABody.preset.id}`, { method: 'DELETE' })
    expect(delRes.status).toBe(200)
    const delBody = (await delRes.json()) as { ok: boolean; presets: { id: string }[] }
    expect(delBody.ok).toBe(true)
    expect(delBody.presets.map(p => p.id)).toEqual([saveBBody.preset.id])

    // Applying or deleting non-existent preset returns 404
    expect((await app.request(`/api/presets/${saveABody.preset.id}/apply`, { method: 'POST' })).status).toBe(404)
    expect((await app.request(`/api/presets/${saveABody.preset.id}`, { method: 'DELETE' })).status).toBe(404)
  })
})
