import { serve } from '@hono/node-server'
import { createApp } from './app'
import { loadEnv } from './env'
import { LocalStore } from './store'

const env = loadEnv()
const store = new LocalStore(env.dataDir)
const secret = await store.init(env.secret)
const access = await store.readAccess()
const app = createApp({ env, store, secret })

const server = serve({ fetch: app.fetch, port: env.port, hostname: env.host }, info => {
  console.log(`server listening on http://${info.address}:${info.port} (data: ${env.dataDir}, password: ${access.password ? 'enabled' : 'disabled'})`)
})

const stop = () => {
  server.close(() => process.exit(0))
}
process.on('SIGTERM', stop)
process.on('SIGINT', stop)
