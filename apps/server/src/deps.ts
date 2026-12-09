import type { Db, Queryable } from './db'
import type { Env } from './env'
import type { Limiters } from './ratelimit'
import type { SiteCache } from './sites'

export interface Deps {
  db: Db
  env: Env
  limiters: Limiters
  cache: SiteCache
  now: () => Date
}

export type EventKind =
  | 'activate' | 'publish' | 'reset_token' | 'sensitive_block'
  | 'takedown' | 'restore' | 'ban' | 'reissue' | 'revoke' | 'tokens_batch'

/** Feeds the ops overview's recent-activity list (ARCHITECTURE §16.5). */
export async function logEvent(
  q: Queryable,
  kind: EventKind,
  refs: { userId?: string; siteId?: string; detail?: Record<string, unknown> },
) {
  await q.query('INSERT INTO events (kind, user_id, site_id, detail) VALUES ($1, $2, $3, $4)', [
    kind, refs.userId ?? null, refs.siteId ?? null, refs.detail ? JSON.stringify(refs.detail) : null,
  ])
}
