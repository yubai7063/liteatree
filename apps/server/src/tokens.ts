import { randomUUID } from 'node:crypto'
import { generateToken, sha256, tokenHint } from './crypto'
import type { Db } from './db'

export const MAX_BATCH = 5000

/** Creates `count` unused tokens; the plaintext is returned once and never stored (§4.1). */
export async function createTokens(db: Db, count: number, batch: string): Promise<string[]> {
  const tokens = Array.from({ length: count }, generateToken)
  await db.tx(async q => {
    for (const token of tokens)
      await q.query(`INSERT INTO tokens (id, token_hash, token_hint, status, batch) VALUES ($1, $2, $3, 'unused', $4)`,
        [randomUUID(), sha256(token), tokenHint(token), batch])
  })
  return tokens
}

const csvField = (s: string) => `"${s.replace(/"/g, '""')}"`
export const tokensCsv = (tokens: string[], batch: string) =>
  'token,batch\n' + tokens.map(t => `${t},${csvField(batch)}`).join('\n') + '\n'
