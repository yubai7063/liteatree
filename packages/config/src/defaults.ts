import type { TreeConfig } from './schema'

// Values mirror upstream aurora-noel @4db1dd0 so the default config
// reproduces the original look (ARCHITECTURE §15, P0).
export const DEFAULT_CONFIG: TreeConfig = {
  version: 1,
  theme: 'aurora-peaks',
  sky: {
    type: 'aurora',
    // Raw shader values ×255 (see renderer sky.js): horizon, zenith,
    // aurora low (or horizon glow for 'gradient'), aurora high, aurora violet, stars
    colors: ['#0b2231', '#030711', '#03734f', '#13e69c', '#61189e', '#94c2ff'],
    starDensity: 0.5,
  },
  terrain: {
    type: 'mountains',
    // Roles: far ridge, middle ridge, near ridge, snow caps, pines, snowfield,
    // deep shadow, window lights (renderer terrain.js)
    palette: ['#152e44', '#132b3c', '#0e2634', '#456274', '#193647', '#213e4b', '#05111e', '#ffd48c'],
    fog: { color: '#142b3b', near: 37, far: 72 },
  },
  tree: {
    primary: '#ffd98a',
    accent: '#ff5964',
    needles: 'spruce',
    particles: 6000,
    topper: 'star',
  },
  decor: {
    boxes: 220,
    bells: 220,
    boxColors: ['#a02a41', '#2d7561'],
    bellColor: '#f2c14e',
    garland: 'warm',
  },
  weather: { snow: 0.7 },
  effects: { bloom: 0.31, lite: false },
  text: {
    pageTitle: 'Merry Christmas',
    name: '',
    message: '愿今夜的星光，落在你身旁。',
    introText: '点击任意处 · 进入璀璨圣诞树',
    countdown: { enabled: true, target: 'christmas', label: '距离圣诞节' },
  },
  gallery: { photos: [] },
  audio: { tracks: [{ assetId: 'default', title: 'Silent Night · Music Box' }] },
}
