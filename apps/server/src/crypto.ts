import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'

// ARCHITECTURE §4.1: XMAS-XXXX-XXXX-XXXX-XXXX from an alphabet without 0 O 1 I L.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
const BODY_LENGTH = 16

export function generateToken(): string {
  let body = ''
  for (let i = 0; i < BODY_LENGTH; i++) body += ALPHABET[randomInt(ALPHABET.length)]
  return 'XMAS-' + body.match(/.{4}/g)!.join('-')
}

/** Canonical form of what a user typed or pasted, or null if it can't be a token. */
export function normalizeToken(input: string): string | null {
  let body = input.toUpperCase().replace(/[\s-]/g, '')
  if (body.startsWith('XMAS')) body = body.slice(4)
  if (body.length !== BODY_LENGTH || [...body].some(ch => !ALPHABET.includes(ch))) return null
  return 'XMAS-' + body.match(/.{4}/g)!.join('-')
}

export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')
export const tokenHint = (token: string) => token.slice(-4)
export const randomId = () => randomBytes(32).toString('base64url')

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
