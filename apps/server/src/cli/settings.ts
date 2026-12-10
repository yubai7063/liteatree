// Until the ops "system" page exists (ARCHITECTURE §15, after launch):
//   pnpm ops:settings                              show current values
//   pnpm ops:settings --shutdown 2027-02-28 --notice-from 2027-01-01
//   pnpm ops:settings --activation off|on
//   pnpm ops:settings --words words.txt            replace the sensitive-word list (one per line)
import { readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { connect, migrate } from '../db'
import { readEnv } from '../env'
import { readSettings, writeSetting } from '../settings'

const { values } = parseArgs({
  options: { shutdown: { type: 'string' }, 'notice-from': { type: 'string' }, activation: { type: 'string' }, words: { type: 'string' } },
})
const isoDate = (s: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s))) throw new Error(`not a YYYY-MM-DD date: ${s}`)
  return s
}
const db = connect(readEnv().databaseUrl)
await migrate(db)
if (values.shutdown) await writeSetting(db, 'shutdownAt', isoDate(values.shutdown))
if (values['notice-from']) await writeSetting(db, 'noticeFrom', isoDate(values['notice-from']))
if (values.activation) {
  if (!['on', 'off'].includes(values.activation)) throw new Error('--activation takes on or off')
  await writeSetting(db, 'activationOpen', values.activation === 'on')
}
if (values.words) {
  const words = [...new Set((await readFile(values.words, 'utf8')).split('\n').map(w => w.trim()).filter(Boolean))]
  await writeSetting(db, 'sensitiveWords', words)
}
const { sensitiveWords, ...rest } = await readSettings(db)
console.log({ ...rest, sensitiveWords: `${sensitiveWords.length} 条` })
await db.close()
