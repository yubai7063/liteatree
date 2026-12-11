import type { Context } from 'hono'
import { fail } from './http'

const MB = 1024 ** 2

export const MEDIA_LIMITS = {
  thumb: 2 * MB,
  large: 20 * MB,
  audio: 30 * MB,
} as const

const ascii = (b: Uint8Array, start: number, end: number) => String.fromCharCode(...b.subarray(start, end))

/** Accepts JPEG or WebP (browser compresses to WebP when supported, JPEG fallback on Safari). */
export function imageType(b: Uint8Array): 'jpg' | 'webp' | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg'
  if (b.length >= 12 && ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP') return 'webp'
  return null
}

/** mp3: an ID3 tag or an MPEG audio frame sync. m4a: an ISO media `ftyp` box with an audio brand. */
export function audioType(b: Uint8Array): 'mp3' | 'm4a' | null {
  if (b.length >= 3 && (ascii(b, 0, 3) === 'ID3' || (b[0] === 0xff && (b[1]! & 0xe0) === 0xe0))) return 'mp3'
  if (b.length >= 12 && ascii(b, 4, 8) === 'ftyp' && ['M4A ', 'M4B ', 'mp42', 'mp41', 'isom', 'iso2', 'dash'].includes(ascii(b, 8, 12)))
    return 'm4a'
  return null
}

export async function formFiles<K extends string>(c: Context, names: K[]): Promise<Record<K, Uint8Array>> {
  const body = await c.req.parseBody().catch(() => fail(400, 'bad_request'))
  const out = {} as Record<K, Uint8Array>
  for (const name of names) {
    const file = body[name]
    if (!(file instanceof File)) return fail(400, 'bad_request', { missing: name })
    out[name] = new Uint8Array(await file.arrayBuffer())
  }
  return out
}
