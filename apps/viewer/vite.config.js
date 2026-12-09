import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The server serves the build under /_v/ on both admin.{domain} (preview) and {sub}.{domain} (ARCHITECTURE §16.2).
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/_v/' : '/',
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5173 },
}))
