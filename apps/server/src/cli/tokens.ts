// pnpm ops:tokens --count 50 --batch "闲鱼 · 12 月第 1 批" > tokens.csv
// The ops console does the same from the browser (§16.3). Plaintext tokens appear only in this output; the DB keeps hashes (§4.1).
import { parseArgs } from 'node:util'
import { connect, migrate } from '../db'
import { readEnv } from '../env'
import { createTokens, MAX_BATCH, tokensCsv } from '../tokens'

const { values } = parseArgs({ options: { count: { type: 'string' }, batch: { type: 'string' } } })
const count = Number(values.count)
const batch = values.batch ?? ''
if (!Number.isInteger(count) || count < 1 || count > MAX_BATCH || !batch) {
  console.error(`usage: pnpm ops:tokens --count N --batch "备注"   (1 ≤ N ≤ ${MAX_BATCH})`)
  process.exit(1)
}
const db = connect(readEnv().databaseUrl)
await migrate(db)
const tokens = await createTokens(db, count, batch)
await db.close()
process.stdout.write(tokensCsv(tokens, batch))
console.error(`generated ${count} tokens in batch ${batch}`)
