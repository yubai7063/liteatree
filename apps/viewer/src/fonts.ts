import type { TextFont } from '@tree/config'

// Self-hosted fonts (all OFL), cut into slices by unicode-range: a visitor downloads only the
// slices the text needs. The @font-face rules load only once a font is chosen; styles.css applies it.
const loaders: Record<TextFont, () => Promise<unknown>> = {
  sans: async () => {},
  serif: () => Promise.all([import('@fontsource/noto-serif-sc/400.css'), import('@fontsource/noto-serif-sc/700.css')]),
  kai: () => Promise.all([import('lxgw-wenkai-webfont/lxgwwenkai-regular.css'), import('lxgw-wenkai-webfont/lxgwwenkai-bold.css')]),
  brush: () => import('@fontsource/ma-shan-zheng/400.css'),
  // Excalidraw's hand-drawn pair: Xiaolai here, Excalifont for Latin in styles.css.
  hand: () => import('cn-fontsource-xiaolai-sc-regular/font.css'),
}

/** On failure the text stays in the system fallback font. */
export const loadTextFont = (font: TextFont) => loaders[font]().catch(() => {})
