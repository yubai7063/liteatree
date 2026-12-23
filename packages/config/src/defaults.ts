import type { TreeConfig } from './schema'

// Values mirror upstream aurora-noel @4db1dd0 so the default config
// reproduces the original look (ARCHITECTURE §15, P0).
export const DEFAULT_CONFIG: TreeConfig = {
  version: 3,
  theme: 'aurora-peaks',
  // Raw shader values ×255 (renderer sky.js). The aurora preset with the upstream colours; the other layers' colours
  // are what they show when switched on. The moon follows the real lunar phase of the visitor's day.
  sky: {
    horizon: '#0b2231',
    zenith: '#030711',
    stars: { enabled: true, density: 0.4, brightness: 0.35, size: 0.3, color: '#94c2ff', twinkle: false, twinkleSpeed: 0.4 },
    // low, high, violet
    aurora: { enabled: true, intensity: 0.5, height: 0.5, tilt: 0.35, colors: ['#03734f', '#13e69c', '#61189e'] },
    // core, glow, dust edge
    milkyWay: { enabled: false, intensity: 0.5, tilt: 0.75, colors: ['#1b2c55', '#3a5a9a', '#3b2a70'] },
    // horizon, band above it, upper tint
    glow: { enabled: false, intensity: 0.5, height: 0.5, colors: ['#3a6a7a', '#5a9ab0', '#2a2a6a'] },
    moon: { enabled: true },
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
    // Upstream gave the primary 62% of the stardust; with the accent's 35% beside it that fell to 49%.
    // The default lifts it to 55% and brightens it; brightness 0 is the upstream primary.
    primaryEnabled: true,
    primaryBrightness: 0.4,
    // Upstream gave the accent 18% of the stardust at the primary's brightness (accentBrightness 0).
    accentEnabled: true,
    // Primary 61 : accent 39 of the coloured 80%, the 55 : 35 these two had before colorMix.
    colorMix: 0.61,
    accentBrightness: 0.6,
    needles: 'spruce',
    particles: 6000,
    strands: 9000,
    topper: 'star',
    topperSize: 1,
    rotate: { enabled: true, speed: 0.5 },
    assemble: true,
    topperBurst: 1,
    // 0.5 = 1.35x the ball first shipped on 2026-12-10.
    burstSize: 0.5,
  },
  decor: {
    boxes: 220,
    bells: 220,
    boxColors: ['#a02a41', '#2d7561'],
    bellColor: '#f2c14e',
    garland: 'warm',
    garlandAccent: { enabled: false, share: 0.4 },
  },
  // Snow 0.5 is the version 1 maximum (2000 flakes); above it the count climbs to 5× that (renderer scene.js).
  weather: { snow: 0.35 },
  // lite: every visitor gets the lite renderer path. Otherwise only ?lite turns it on (viewer main.jsx).
  effects: { bloom: 0.31, lite: false },
  text: {
    pageTitle: 'Merry Christmas',
    name: '',
    message: '愿今夜的星光，落在你身旁。',
    font: 'sans',
    introText: '点击任意处 · 进入璀璨圣诞树',
    countdown: { enabled: true, mode: 'countdown', target: 'christmas', label: '距离圣诞节', suffix: '', units: 'days' },
  },
  gallery: { photos: [] },
  audio: { autoplay: true, tracks: [{ assetId: 'default', title: 'Silent Night · Music Box' }] },
}
