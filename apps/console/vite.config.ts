import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Built output is served by apps/server on admin.{domain} (ARCHITECTURE §16.3).
// `pnpm dev:console` proxies the API, media and the preview iframe to a running `pnpm dev:server`.
const server = 'http://admin.localhost:8787'
const proxy = { target: server, changeOrigin: true, headers: { origin: server } }

export default defineConfig({
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5174, proxy: { '/api': proxy, '/media': proxy, '/_v': proxy } },
})
