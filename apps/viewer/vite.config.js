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

// Fontsource lists a .woff next to every .woff2; no browser that runs the viewer needs it.
// The Xiaolai package sets no font-display, which would hide the text while it loads.
function fontCss() {
  return {
    name: 'font-css',
    enforce: 'pre',
    transform(code, id) {
      if (/cn-fontsource-xiaolai.*\.css/.test(id)) {
        return { code: code.replace(/@font-face\s*\{/g, '@font-face {font-display: swap;'), map: null }
      }
      if (!/@fontsource\/.*\.css/.test(id)) return
      return { code: code.replace(/,\s*url\([^)]*\.woff\)\s*format\('woff'\)/g, ''), map: null }
    },
  }
}

export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/_v/' : '/',
  plugins: [react(), preloadRenderer(), fontCss()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api': server,
      '/media/': server,
    },
  },
}))
