import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const server = process.env.API_ORIGIN || 'http://127.0.0.1:8787'

function preloadRenderer() {
  return {
    name: 'preload-renderer',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        if (!ctx.bundle) return
        const tags = []
        for (const chunk of Object.values(ctx.bundle)) {
          if (chunk.type === 'chunk' && chunk.facadeModuleId?.includes('packages/renderer/')) {
            tags.push({
              tag: 'link',
              attrs: { rel: 'modulepreload', crossorigin: true, href: `/_v/${chunk.fileName}` },
              injectTo: 'head',
            })
          }
        }
        return tags
      },
    },
  }
}

export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/_v/' : '/',
  plugins: [react(), preloadRenderer()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': server,
      '/media/': server,
    },
  },
}))
