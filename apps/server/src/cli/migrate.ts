import { connect, migrate } from '../db'
import { readEnv } from '../env'

const db = connect(readEnv().databaseUrl)
const applied = await migrate(db)
console.log(applied.length ? 'applied: ' + applied.join(', ') : 'up to date')
await db.close()
