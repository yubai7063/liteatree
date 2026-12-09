// pnpm ops:tokens --count 50 --batch "闲鱼 · 12 月第 1 批" > tokens.csv
// Until the ops console exists (P3). Plaintext tokens appear only in this output; the DB keeps hashes (§4.1).
import { randomUUID } from 'node:crypto'
import { parseArgs } from 'node:util'
import { generateToken, sha256, tokenHint } from '../crypto'
import { connect, migrate } from '../db'
import { readEnv } from '../env'

const { values } = parseArgs({ options: { count: { type: 'string' }, batch: { type: 'string' } } })
const count = Number(values.count)
const batch = values.batch ?? ''
if (!Number.isInteger(count) || count < 1 || count > 5000 || !batch) {
  console.error('usage: pnpm ops:tokens --count N --batch "备注"   (1 ≤ N ≤ 5000)')
  process.exit(1)
}
const db = connect(readEnv().databaseUrl)
await migrate(db)
const tokens = Array.from({ length: count }, generateToken)
await db.tx(async q => {
  for (const token of tokens)
    await q.query(`INSERT INTO tokens (id, token_hash, token_hint, status, batch) VALUES ($1, $2, $3, 'unused', $4)`,
      [randomUUID(), sha256(token), tokenHint(token), batch])
})
await db.close()
const csv = (s: string) => `"${s.replace(/"/g, '""')}"`
process.stdout.write('token,batch\n' + tokens.map(t => `${t},${csv(batch)}`).join('\n') + '\n')
console.error(`generated ${count} tokens in batch ${batch}`)
