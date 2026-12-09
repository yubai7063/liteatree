import { checkSubdomainFormat, findSensitive, type TreeConfig } from '@tree/config'
import type { Queryable } from './db'

/** Every assetId a config points at ('default' is the bundled track, not an asset). */
export function assetIdsOf(config: TreeConfig | null | undefined): string[] {
  if (!config) return []
  return [
    ...config.gallery.photos.map(p => p.assetId),
    ...config.audio.tracks.map(t => t.assetId).filter(id => id !== 'default'),
  ]
}

export type SubdomainReason = 'format' | 'reserved' | 'blocked' | 'taken'

const HOLD_DAYS = 30

/** ARCHITECTURE §5: format → reserved → sensitive / cooling down → taken. null means available. */
export async function subdomainUnavailable(
  q: Queryable, name: string, words: string[], now: Date,
): Promise<SubdomainReason | null> {
  const format = checkSubdomainFormat(name)
  if (format) return format
  if (findSensitive(name, words).length) return 'blocked'
  const [hold] = await q.query(
    `SELECT 1 FROM subdomain_holds WHERE subdomain = $1 AND released_at > $2::timestamptz - interval '${HOLD_DAYS} days'`,
    [name, now],
  )
  if (hold) return 'blocked'
  const [site] = await q.query('SELECT 1 FROM sites WHERE subdomain = $1', [name])
  return site ? 'taken' : null
}

/** Marks which of a user's assets the draft or the published version uses (§16.3, orphan cleanup). */
export async function refreshReferenced(q: Queryable, userId: string) {
  const [row] = await q.query<{ draft: TreeConfig; published: TreeConfig | null }>(
    `SELECT s.draft_config AS draft, v.config AS published
       FROM sites s LEFT JOIN site_versions v ON v.id = s.published_version_id
      WHERE s.user_id = $1`,
    [userId],
  )
  const ids = row ? [...assetIdsOf(row.draft), ...assetIdsOf(row.published)] : []
  await q.query('UPDATE assets SET referenced = (id::text = ANY($2::text[])) WHERE user_id = $1', [userId, ids])
  return new Set(ids)
}

/** What the viewer host needs to answer a request for {sub}. */
export interface PublicSite {
  siteId: string
  userId: string
  status: 'live' | 'taken_down'
  config: TreeConfig | null
  assetIds: Set<string>
  passwordHash: string | null
  passwordVer: number
}

/**
 * In-memory lookup by subdomain (§3.2). Writers call invalidate() on publish, password change and takedown;
 * the TTL only bounds staleness from writes made outside this process (CLI scripts).
 */
export class SiteCache {
  private entries = new Map<string, { site: PublicSite | null; at: number }>()

  constructor(private db: Queryable, private ttlMs = 60_000, private max = 2_000) {}

  async get(subdomain: string): Promise<PublicSite | null> {
    const hit = this.entries.get(subdomain)
    if (hit && Date.now() - hit.at < this.ttlMs) return hit.site
    const site = await this.load(subdomain)
    if (this.entries.size >= this.max) this.entries.delete(this.entries.keys().next().value!)
    this.entries.set(subdomain, { site, at: Date.now() })
    return site
  }

  invalidate(subdomain: string) {
    this.entries.delete(subdomain)
  }

  private async load(subdomain: string): Promise<PublicSite | null> {
    const [row] = await this.db.query<{
      id: string; user_id: string; status: 'live' | 'taken_down'; config: TreeConfig | null
      password_hash: string | null; password_ver: number
    }>(
      `SELECT s.id, s.user_id, s.status, v.config, s.password_hash, s.password_ver
         FROM sites s LEFT JOIN site_versions v ON v.id = s.published_version_id
        WHERE s.subdomain = $1`,
      [subdomain],
    )
    if (!row) return null
    return {
      siteId: row.id,
      userId: row.user_id,
      status: row.status,
      config: row.config,
      assetIds: new Set(assetIdsOf(row.config)),
      passwordHash: row.password_hash,
      passwordVer: row.password_ver,
    }
  }
}
