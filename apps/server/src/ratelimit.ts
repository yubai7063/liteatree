/** Fixed-window counters in memory. One server process (ARCHITECTURE §2), so no shared store. */
export class RateLimiter {
  private hits = new Map<string, { count: number; resetAt: number }>()

  constructor(private windows: { limit: number; ms: number }[], private now = () => Date.now()) {}

  /** Counts one attempt for key; returns false once any window is over its limit. */
  hit(key: string): boolean {
    const now = this.now()
    let allowed = true
    for (const { limit, ms } of this.windows) {
      const id = ms + ':' + key
      let entry = this.hits.get(id)
      if (!entry || entry.resetAt <= now) this.hits.set(id, (entry = { count: 0, resetAt: now + ms }))
      entry.count++
      if (entry.count > limit) allowed = false
    }
    if (this.hits.size > 50_000) this.sweep(now)
    return allowed
  }

  private sweep(now: number) {
    for (const [id, entry] of this.hits) if (entry.resetAt <= now) this.hits.delete(id)
  }
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE

export const createLimiters = (now?: () => number) => ({
  /** §4.2: login per IP, 10/min and 50/hour. */
  login: new RateLimiter([{ limit: 10, ms: MINUTE }, { limit: 50, ms: HOUR }], now),
  /** §16.3: subdomain availability checks per IP. */
  subdomain: new RateLimiter([{ limit: 60, ms: MINUTE }], now),
  /** §16.2: access password per IP + subdomain. */
  unlock: new RateLimiter([{ limit: 5, ms: MINUTE }, { limit: 30, ms: HOUR }], now),
  /** Ops password and TOTP attempts per IP. */
  ops: new RateLimiter([{ limit: 5, ms: MINUTE }, { limit: 30, ms: HOUR }], now),
})
export type Limiters = ReturnType<typeof createLimiters>
