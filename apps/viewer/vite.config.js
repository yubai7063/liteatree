import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const server = process.env.API_ORIGIN || 'http://127.0.0.1:8787'

export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/_v/' : '/',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': server,
      '/media': server,
    },
  },
}))
