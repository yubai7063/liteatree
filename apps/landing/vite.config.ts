import { defineConfig } from 'vite'

// Built output is served by apps/server on the apex domain (ARCHITECTURE §10.1, §16.3),
// which also fills in <meta name="tree:buy"> from BUY_URL.
export default defineConfig({
  server: { host: '127.0.0.1', port: 5175 },
})
