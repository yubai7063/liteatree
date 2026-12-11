import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Aperture, CircleHelp, Hand, Images, Mouse, Music2, Pause, SlidersHorizontal, Sparkles, TreePine, X } from 'lucide-react'
import { safeResolveConfig } from '@tree/config'
import '@tree/ui/tokens.css'
import './styles.css'
import { api, ApiError } from './api'
import { useSound } from './sound'
import { HandController } from './hand'
import { Intro } from './intro'
import { Title } from './title'
import { countdown, elapsed } from './countdown'
import { PhotoViewer } from './photo-viewer'
import { SettingsDrawer } from './editor/SettingsDrawer'

const params = new URLSearchParams(location.search)
const emptyHand = { x: 0.5, y: 0.5, present: false, gesture: 'idle' }
const mediaUrl = (assetId, size) => '/media/' + encodeURIComponent(assetId) + '/' + size
const trackUrl = track => track.assetId === 'default'
  ? import.meta.env.BASE_URL + 'audio/silent-night-music-box.mp3'
  : mediaUrl(track.assetId, 'audio')
let sceneModule
const loadScene = () => sceneModule ??= import('@tree/renderer')

async function loadBoot() {
  if (window.__TREE_BOOT__) return window.__TREE_BOOT__
  if (window.__TREE__) return { locked: false, config: window.__TREE__ }
  // Dev mode: try local server first, fall back to fixture when running viewer standalone.
  try {
    const res = await api('/api/config')
    return { locked: false, config: res.config }
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      return {
        locked: true,
        intro: {
          pageTitle: 'Merry Christmas',
          name: '',
          message: '愿今夜的星光，落在你身旁。',
          introText: '输入访问密码 · 点亮圣诞树',
        },
      }
    }
  }
  if (import.meta.env.DEV) {
    const name = params.get('fixture') || 'default'
    const response = await fetch('/fixtures/' + encodeURIComponent(name) + '.json')
    if (response.ok) return { locked: false, config: await response.json() }
  }
  return { locked: false, config: {} }
}

const pad = value => String(value).padStart(2, '0')
function Countdown({ settings }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  if (settings.mode === 'elapsed' && settings.target !== 'christmas') return <Elapsed now={now} settings={settings} />
  const { festive, values } = countdown(now, settings.target)
  const label = festive && settings.target === 'christmas' ? '今天是圣诞节' : settings.label
  return (
    <div className="countdown" aria-label={label}>
      <div className="countdown-label"><span />{label}<span /></div>
      <Clock values={values} />
    </div>
  )
}

function Clock({ values, days = pad }) {
  return (
    <div className="countdown-digits">
      {values.map((value, index) => (
        <div className="countdown-unit" key={index}>
          <strong>{index ? pad(value) : days(value)}</strong><span>{['天', '时', '分', '秒'][index]}</span>
        </div>
      ))}
    </div>
  )
}

function Elapsed({ now, settings: { label, suffix, units, target } }) {
  const time = elapsed(now, target)
  const parts = units === 'years' ? [...(time.years ? [[time.years, '年']] : []), [time.yearDays, '天']] : [[time.days, '天']]
  const spoken = label + (units === 'clock' ? time.clock.map((v, i) => v + ['天', '时', '分', '秒'][i]).join('') : parts.map(([v, u]) => v + u).join('')) + suffix
  return (
    <div className="countdown is-elapsed" aria-label={spoken} role="timer">
      {label && <div className="countdown-label"><span />{label}<span /></div>}
      {units === 'clock'
        ? <Clock values={time.clock} days={String} />
        : (
          <div className="elapsed-line" aria-hidden="true">
            {parts.map(([value, unit]) => <span className="elapsed-part" key={unit}><strong>{value}</strong><span>{unit}</span></span>)}
            {suffix && <span className="elapsed-suffix">{suffix}</span>}
          </div>
        )}
    </div>
  )
}

const titles = { gallery: '回忆相册', help: '操作指南' }
function Panel({ kind, close, children }) {
  const ref = useRef(null)
  const id = useId()
  useEffect(() => {
    const dialog = ref.current
    if (!dialog.open) dialog.showModal()
    return () => { if (dialog.open) dialog.close() }
  }, [])
  return (
    <dialog
      className="panel"
      ref={ref}
      aria-labelledby={id}
      onCancel={event => { event.preventDefault(); close() }}
      onClick={event => { if (event.target === event.currentTarget) close() }}
    >
      <div className="panel-inner">
        <header className="panel-heading">
          <h2 id={id}>{titles[kind]}</h2>
          <button type="button" className="icon-button" aria-label="关闭面板" onClick={close}><X size={19} /></button>
        </header>
        <div className="panel-content">{children}</div>
      </div>
    </dialog>
  )
}

function Gallery({ photos, open }) {
  if (!photos.length) return <p className="gallery-empty">相册里还没有照片。</p>
  return (
    <div className="gallery-panel">
      <div className="gallery-grid">
        {photos.map((photo, index) => (
          <figure className="gallery-item" key={photo.assetId} onClick={() => open(index)}>
            <img src={mediaUrl(photo.assetId, 'thumb')} alt={photo.caption || `照片 ${index + 1}`} loading="lazy" />
            {photo.caption && <figcaption>{photo.caption}</figcaption>}
          </figure>
        ))}
      </div>
    </div>
  )
}

function Help() {
  return (
    <div className="help-list">
      <p><Mouse size={19} /><span><strong>鼠标与触控</strong>拖动屏幕可环绕欣赏圣诞树，滚轮或双指缩放视野，长按画面可让光粒子绽放。</span></p>
      <p><Images size={19} /><span><strong>照片卡片</strong>点击树上的任意照片或「回忆相册」按钮可放大查看。</span></p>
      <p><SlidersHorizontal size={19} /><span><strong>实时装扮</strong>点击底部「装扮」按钮可随时调整主题、天空、星尘、文字、照片与背景音乐，改动会实时生效并自动保存。</span></p>
      <p><Hand size={19} /><span><strong>手势控制</strong>开启摄像头后，用食指移动光标，张开手掌或捏合绽放星光，张开手掌左右移动可旋转光粒子。</span></p>
    </div>
  )
}

function sceneLayout() {
  const world = document.querySelector('.world'), hero = document.querySelector('.hero-copy'), dock = document.querySelector('.dock')
  if (!world || !hero || !dock) return null
  const base = world.getBoundingClientRect().top
  return { top: hero.getBoundingClientRect().bottom - base, bottom: dock.getBoundingClientRect().top - base, elements: [hero, dock] }
}

function App({ initialBoot }) {
  const [locked, setLocked] = useState(Boolean(initialBoot.locked))
  const [config, setConfig] = useState(() => safeResolveConfig(initialBoot.config ?? {}).config)
  const [introMeta, setIntroMeta] = useState(() => initialBoot.intro ?? config.text)
  const [intro, setIntro] = useState(true)
  const [revealing, setRevealing] = useState(false)
  const [panel, setPanel] = useState(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [saveState, setSaveState] = useState('idle')
  const [mode, setMode] = useState('tree')
  const [tracking, setTracking] = useState(false)
  const [cameraStatus, setCameraStatus] = useState('off')
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState(false)
  const [trackIndex, setTrackIndex] = useState(0)
  const [photoIndex, setPhotoIndex] = useState(null)

  const view = useRef(null), world = useRef(null), hand = useRef(emptyHand), level = useRef(0)
  const latestConfig = useRef(config)
  latestConfig.current = config
  const saveTimer = useRef(null)
  const pendingConfig = useRef(null)

  const lite = params.has('lite') ? true : params.has('full') ? false : Boolean(config.effects.lite)
  const { text, audio: { tracks } } = config
  const sound = useSound(level, config.audio.autoplay)
  const safeTrackIndex = trackIndex < tracks.length ? trackIndex : 0
  const track = tracks[safeTrackIndex]
  const photos = config.gallery.photos

  const openPhoto = useRef(null)
  openPhoto.current = assetId => {
    const index = latestConfig.current.gallery.photos.findIndex(photo => photo.assetId === assetId)
    if (index >= 0) setPhotoIndex(index)
  }

  useEffect(() => {
    document.title = (locked ? introMeta.pageTitle : text.pageTitle) || 'Merry Christmas'
  }, [locked, introMeta.pageTitle, text.pageTitle])

  useEffect(() => {
    if (!locked) loadScene().catch(() => {})
  }, [locked])

  useEffect(() => {
    if (!revealing || locked) return
    let cancelled = false
    loadScene().then(({ createWorld }) => {
      if (cancelled || !view.current) return
      world.current = createWorld(view.current, latestConfig.current, {
        mode: 'view',
        lite,
        hand,
        audio: level,
        onStatus: setStatus,
        onOpenPhoto: id => openPhoto.current(id),
        resolveAsset: mediaUrl,
        layout: sceneLayout,
      })
      world.current.setMode(mode)
    }).catch(err => {
      if (cancelled) return
      console.error(err)
      setError(true)
    })
    return () => {
      cancelled = true
      world.current?.dispose()
      world.current = null
    }
  }, [revealing, locked, lite])

  useEffect(() => {
    if (!locked) world.current?.apply(config)
  }, [config, locked])

  useEffect(() => {
    world.current?.setMode(mode)
  }, [mode])

  const persist = useCallback(async next => {
    setSaveState('saving')
    try {
      await api('/api/config', { method: 'PUT', json: { config: next } })
      setSaveState('saved')
    } catch (err) {
      console.error('Failed to save config:', err)
      setSaveState('error')
    }
  }, [])

  const edit = useCallback(update => {
    setConfig(prev => {
      const next = update(prev)
      pendingConfig.current = next
      clearTimeout(saveTimer.current)
      setSaveState('saving')
      saveTimer.current = setTimeout(() => {
        if (pendingConfig.current) persist(pendingConfig.current)
      }, 400)
      return next
    })
  }, [persist])

  useEffect(() => () => clearTimeout(saveTimer.current), [])

  const handleRemoveMedia = useCallback(assetId => {
    api(`/api/media/${encodeURIComponent(assetId)}`, { method: 'DELETE' }).catch(err => {
      console.error('Failed to delete media:', err)
    })
  }, [])

  const handleSubmitPassword = useCallback(async password => {
    try {
      const res = await api('/api/unlock', { method: 'POST', json: { password } })
      const resolved = safeResolveConfig(res.config ?? {}).config
      setConfig(resolved)
      setIntroMeta(resolved.text)
      setLocked(false)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'too_many_attempts') {
        throw new Error('尝试次数太多，请稍后再试')
      }
      throw new Error('密码不正确，请再试一次')
    }
  }, [])

  function toggleHand() {
    setCameraStatus(tracking ? 'off' : 'loading')
    setTracking(!tracking)
  }

  const gestureLabel = { idle: '静待星光', burst: '绽放', hover: '悬停' }[status]
  const wish = text.name ? <><strong>{text.name}</strong>，{text.message}</> : text.message

  return (
    <div
      className="app"
      data-lite={lite}
      onPointerDownCapture={event => {
        if (!event.target.closest('[data-sound-toggle]') && !event.target.closest('.settings-drawer')) sound.unlock()
      }}
    >
      <audio
        ref={sound.element}
        src={!locked && track ? trackUrl(track) : undefined}
        preload="auto"
        loop={tracks.length === 1}
        onEnded={() => setTrackIndex(index => (index + 1) % Math.max(1, tracks.length))}
      />
      <div className="world" ref={view} />
      {revealing && !locked && (
        <>
          <div className="scene-shade" aria-hidden="true" />
          <header className="topbar">
            <span />
            <div className="header-actions">
              <div className="status" data-active={status !== 'idle'} aria-live="polite">
                <span className="status-dot" /><span>{mode === 'tree' ? '圣诞树' : '星光漂浮'}</span><i /><span>{gestureLabel}</span>{lite && <small>LITE</small>}
              </div>
              {track && (
                <button
                  type="button"
                  className="icon-button music-toggle"
                  data-sound-toggle
                  aria-label={sound.playing ? '暂停音乐' : '播放音乐'}
                  title={sound.playing ? '暂停音乐' : '播放音乐'}
                  onClick={sound.toggle}
                  aria-pressed={sound.playing}
                >
                  {sound.playing ? <Pause size={17} /> : <Music2 size={19} />}
                </button>
              )}
            </div>
          </header>
          <main className="hero">
            <div className="hero-copy">
              <h1><Title text={text.pageTitle} /></h1>
              <p className={'hero-wish' + (text.name ? ' is-personal' : '')}>{wish}</p>
              {text.countdown.enabled && <div className="hero-actions"><Countdown settings={text.countdown} /></div>}
            </div>
          </main>
          <nav className="dock" aria-label="场景工具">
            <button onClick={() => setMode(mode === 'tree' ? 'float' : 'tree')} aria-pressed={mode === 'float'}>
              {mode === 'tree' ? <Sparkles size={20} /> : <TreePine size={20} />}<span>{mode === 'tree' ? '星光漂浮' : '圣诞树'}</span>
            </button>
            <button onClick={() => setPanel('gallery')}><Images size={20} /><span>回忆相册</span></button>
            <button onClick={toggleHand} aria-pressed={tracking} data-camera={cameraStatus}>
              <Hand size={20} /><span>手势控制</span>
            </button>
            <button onClick={() => setDrawerOpen(open => !open)} aria-pressed={drawerOpen}>
              <SlidersHorizontal size={20} /><span>装扮</span>
            </button>
          </nav>
          <footer className="footer">
            <div className="quick-hints">
              <span><Mouse size={15} /><span className="mouse-text">拖动旋转 · 滚轮缩放</span><span className="touch-text">拖动旋转 · 双指缩放</span></span>
              <i />
              <span><Sparkles size={15} />按住绽放</span>
            </div>
            <button className="help-button" onClick={() => setPanel('help')}><CircleHelp size={17} /><span>操作指南</span></button>
          </footer>
          {tracking && <HandController currentHand={hand} onStatus={setCameraStatus} />}
          {error && (
            <div className="world-error" role="alert">
              <Aperture size={21} /> 当前设备无法打开 3D 场景。请检查浏览器的 WebGL 支持。<a href="?lite">试用轻量模式</a>
            </div>
          )}
          {photoIndex !== null && photos[photoIndex] && (
            <PhotoViewer
              photos={photos}
              index={photoIndex}
              setIndex={setPhotoIndex}
              close={() => setPhotoIndex(null)}
              mediaUrl={mediaUrl}
            />
          )}
          {panel && (
            <Panel key={panel} kind={panel} close={() => setPanel(null)}>
              {panel === 'gallery' && <Gallery photos={photos} open={setPhotoIndex} />}
              {panel === 'help' && <Help />}
            </Panel>
          )}
          {drawerOpen && (
            <SettingsDrawer
              config={config}
              edit={edit}
              saveState={saveState}
              onRetrySave={() => persist(pendingConfig.current ?? config)}
              onRemoveMedia={handleRemoveMedia}
              onClose={() => setDrawerOpen(false)}
            />
          )}
        </>
      )}
      {intro && (
        <Intro
          title={locked ? introMeta.pageTitle : text.pageTitle}
          name={locked ? introMeta.name : text.name}
          message={locked ? introMeta.message : text.message}
          enterText={locked ? introMeta.introText : text.introText}
          blocked={sound.blocked}
          locked={locked}
          onSubmitPassword={handleSubmitPassword}
          onUnlock={sound.unlock}
          onReveal={() => setRevealing(true)}
          onFinish={() => setIntro(false)}
        />
      )}
    </div>
  )
}

function Root() {
  const [boot, setBoot] = useState(null)
  useEffect(() => {
    loadBoot().then(setBoot)
  }, [])
  return boot ? <App initialBoot={boot} /> : null
}

createRoot(document.getElementById('root')).render(<Root />)
