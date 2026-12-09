import { readdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

/** The slice of a SQL client the server uses. Implemented by pg (production) and PGlite (tests). */
export interface Queryable {
  query<T = Record<string, any>>(sql: string, params?: unknown[]): Promise<T[]>
}
export interface Db extends Queryable {
  /** Runs fn in a transaction; rolls back if it throws. */
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>
  close(): Promise<void>
}

// Return timestamps as Date and bigint (counts, sums) as number: no value we store comes near 2^53.
pg.types.setTypeParser(20, Number)

export function connect(url: string): Db {
  const pool = new pg.Pool({ connectionString: url, max: 10 })
  return {
    async query(sql, params) {
      return (await pool.query(sql, params as unknown[])).rows
    },
    async tx(fn) {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const result = await fn({ query: async (sql, params) => (await client.query(sql, params as unknown[])).rows })
        await client.query('COMMIT')
        return result
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally {
        client.release()
      }
    },
    close: () => pool.end(),
  }
}

const MIGRATIONS = fileURLToPath(new URL('../migrations/', import.meta.url))

/** Applies migrations/NNN_*.sql in order, each once. */
export async function migrate(db: Db): Promise<string[]> {
  await db.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())')
  const done = new Set((await db.query<{ name: string }>('SELECT name FROM schema_migrations')).map(r => r.name))
  const applied: string[] = []
  for (const name of (await readdir(MIGRATIONS)).filter(f => f.endsWith('.sql')).sort()) {
    if (done.has(name)) continue
    const sql = await readFile(MIGRATIONS + name, 'utf8')
    await db.tx(async q => {
      for (const statement of splitStatements(sql)) await q.query(statement)
      await q.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name])
    })
    applied.push(name)
  }
  return applied
}

// Migrations are plain DDL without functions or string literals containing ';', so a naive split is enough.
const splitStatements = (sql: string) =>
  sql.replace(/--.*$/gm, '').split(';').map(s => s.trim()).filter(Boolean)
