import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')

/** Constant-time string comparison (hashes both sides first so lengths never leak). */
export function safeEqual(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest()
  const hb = createHash('sha256').update(b).digest()
  return timingSafeEqual(ha, hb)
}

// Signed values: `${payload}.${mac}`, payload is base64url JSON.

export function sign(secret: string, data: object): string {
  const payload = Buffer.from(JSON.stringify(data)).toString('base64url')
  return payload + '.' + mac(secret, payload)
}

export function verify<T>(secret: string, value: string | undefined): T | null {
  if (!value) return null
  const dot = value.lastIndexOf('.')
  if (dot < 1) return null
  const payload = value.slice(0, dot)
  const expected = Buffer.from(mac(secret, payload))
  const actual = Buffer.from(value.slice(dot + 1))
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString()) as T
  } catch {
    return null
  }
}

const mac = (secret: string, payload: string) => createHmac('sha256', secret).update(payload).digest('base64url')
