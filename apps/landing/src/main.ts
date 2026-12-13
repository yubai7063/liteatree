import '@tree/ui/tokens.css'
import './landing.css'
import { createIcons, ArrowRight, CalendarClock, Globe, Images, Lock, Music, Sparkles, TreePine } from 'lucide'
import type { ThemeId } from '@tree/config'
import type { World } from '@tree/renderer'
import treeDesktop from '@tree/ui/assets/tree-desktop.webp'
import treeMobile from '@tree/ui/assets/tree-mobile.webp'
import starryNight from '@tree/ui/assets/theme-starry-night.webp'
import twilightTown from '@tree/ui/assets/theme-twilight-town.webp'
import goldenCandle from '@tree/ui/assets/theme-golden-candle.webp'
import galaxyDream from '@tree/ui/assets/theme-galaxy-dream.jpg'

createIcons({ icons: { ArrowRight, CalendarClock, Globe, Images, Lock, Music, Sparkles, TreePine } })

const root = document.documentElement
root.style.setProperty('--img-desktop', `url(${treeDesktop})`)
root.style.setProperty('--img-mobile', `url(${treeMobile})`)

// Posters for the theme cards, and for the hero when the 3D scene doesn't run.
const posters: Record<ThemeId, string | null> = {
  'aurora-peaks': null, // the default --img-desktop / --img-mobile
  'starry-night': starryNight,
  'twilight-town': twilightTown,
  'golden-candle': goldenCandle,
  'galaxy-dream': galaxyDream,
}

// The console lives on admin.{domain}; sites live on {sub}.{domain} (ARCHITECTURE §3).
const host = location.host.replace(/^www\./, '')
const consoleUrl = `${location.protocol}//admin.${host}/`
document.querySelectorAll<HTMLAnchorElement>('a[data-console]').forEach(link => { link.href = consoleUrl })
document.querySelectorAll('[data-host]').forEach(node => { node.textContent = location.hostname.replace(/^www\./, '') })

const buy = document.querySelector<HTMLMetaElement>('meta[name="tree:buy"]')?.content.trim() ?? ''
document.querySelectorAll<HTMLAnchorElement>('a[data-buy]').forEach(link => {
  if (!/^https?:\/\//.test(buy)) return
  link.href = buy
  link.hidden = false
})

// Hero: the real renderer, or a static poster on low-end devices, with reduced motion, or without WebGL.
const params = new URLSearchParams(location.search)
const nav = navigator as Navigator & { deviceMemory?: number }
const lowEnd = (nav.hardwareConcurrency > 0 && nav.hardwareConcurrency <= 4) || (nav.deviceMemory !== undefined && nav.deviceMemory <= 2)
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const live = params.has('full') || (!params.has('lite') && !lowEnd && !still && webgl())

const scene = document.getElementById('scene')!
const buttons = [...document.querySelectorAll<HTMLButtonElement>('.th')]
let world: World | null = null
let theme: ThemeId = 'aurora-peaks'

for (const button of buttons) {
  const poster = posters[button.dataset.theme as ThemeId]
  if (poster) button.querySelector('i')!.style.backgroundImage = `url(${poster})`
  button.addEventListener('click', () => select(button.dataset.theme as ThemeId))
}

async function select(next: ThemeId) {
  theme = next
  for (const button of buttons) {
    const on = button.dataset.theme === next
    button.setAttribute('aria-pressed', String(on))
    button.querySelector('small')!.textContent = on ? '当前' : ''
  }
  const poster = posters[next]
  scene.style.backgroundImage = poster ? `url(${poster})` : ''
  if (world) world.apply(await themeConfig(next))
}

async function themeConfig(id: ThemeId) {
  const { resolveConfig } = await import('@tree/config')
  return resolveConfig({ theme: id })
}

function webgl() {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'))
  } catch {
    return false
  }
}

async function start() {
  try {
    const [{ createWorld }, config] = await Promise.all([import('@tree/renderer'), themeConfig(theme)])
    // The lite path only on request (?lite); it is never chosen from the screen size.
    world = createWorld(scene, config, { mode: 'view', lite: params.has('lite') })
    const current = await themeConfig(theme)
    if (current.theme !== config.theme) world.apply(current)
    requestAnimationFrame(() => scene.setAttribute('data-live', ''))
    // Stop rendering while the hero is scrolled away.
    new IntersectionObserver(([entry]) => world?.setPaused(!entry.isIntersecting)).observe(scene)
  } catch (error) {
    console.warn('3D scene unavailable, keeping the poster', error)
  }
}

if (live) start()
