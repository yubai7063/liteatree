import type { Queryable } from './db'

/** The settings table (ARCHITECTURE §13). Set with `pnpm ops:settings` until the ops "system" page exists. */
export interface Settings {
  /** ISO date the service shuts down (production: 2027-02-28, i.e. end of that day Beijing time). */
  shutdownAt: string | null
  /** ISO date the console starts showing the shutdown banner (production: 2027-01-01). Console only. */
  noticeFrom: string | null
  /** Manual switch for new activations. */
  activationOpen: boolean
  sensitiveWords: string[]
}

/** Production dates as defaults, so a fresh or cleared settings table still has them. Stored rows win. */
const DEFAULTS: Settings = { shutdownAt: '2027-02-28', noticeFrom: '2027-01-01', activationOpen: true, sensitiveWords: [] }
export const SETTING_KEYS = Object.keys(DEFAULTS) as (keyof Settings)[]

export async function readSettings(db: Queryable): Promise<Settings> {
  const rows = await db.query<{ key: string; value: unknown }>('SELECT key, value FROM settings')
  const settings: Record<string, unknown> = { ...DEFAULTS }
  for (const { key, value } of rows) if (key in DEFAULTS) settings[key] = value
  return settings as unknown as Settings
}

export async function writeSetting<K extends keyof Settings>(db: Queryable, key: K, value: Settings[K]) {
  await db.query(
    'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
    [key, JSON.stringify(value)],
  )
}

const DAY = 86_400_000

/**
 * §4.3 / §12: activation closes when switched off or 7 days before shutdown.
 * `Date.parse('2027-02-28')` is UTC midnight, so with the production date it closes at
 * 2027-02-21T00:00Z = 2027-02-21 08:00 Beijing time.
 */
export function activationOpen(settings: Settings, now: Date): boolean {
  if (!settings.activationOpen) return false
  if (!settings.shutdownAt) return true
  return now.getTime() < Date.parse(settings.shutdownAt) - 7 * DAY
}
