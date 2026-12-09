import { serve } from '@hono/node-server'
import { createApp } from './app'
import { connect, migrate } from './db'
import { readEnv } from './env'
import { cleanup } from './media'
import { createLimiters } from './ratelimit'
import { SiteCache } from './sites'

const env = readEnv()
const db = connect(env.databaseUrl)
const applied = await migrate(db)
if (applied.length) console.log('migrated:', applied.join(', '))

const deps = { db, env, limiters: createLimiters(), cache: new SiteCache(db), now: () => new Date() }
const runCleanup = () => cleanup(deps).catch(error => console.error('cleanup failed', error))
setInterval(runCleanup, 3_600_000).unref()

serve({ fetch: createApp(deps).fetch, port: env.port, hostname: '0.0.0.0' }, info => {
  const base = env.domain === 'localhost' ? `http://admin.localhost:${info.port}` : `https://admin.${env.domain}`
  console.log(`listening on :${info.port} · ${base}`)
})
