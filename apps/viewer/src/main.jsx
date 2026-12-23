import { Suspense, lazy, useCallback, useEffect, useId, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Aperture, CircleHelp, Eye, EyeOff, Hand, Images, Mouse, Music2, Pause, RotateCcw, SlidersHorizontal, Sparkles, TreePine, Upload, X } from 'lucide-react'
import { safeResolveConfig } from '@tree/config'
import '@tree/ui/tokens.css'
import './styles.css'
import { api, ApiError, upload } from './api'
import { findBuiltinTrackBySlug, trackUrl } from './audio'
import { useSound } from './sound'
import { Gate } from './gate'
import { Title } from './title'
import { loadTextFont } from './fonts'
import { countdown, elapsed } from './countdown'

const HandController = lazy(() => import('./hand').then(m => ({ default: m.HandController })))
const PhotoViewer = lazy(() => import('./photo-viewer').then(m => ({ default: m.PhotoViewer })))
const SettingsDrawer = lazy(() => import('./editor/SettingsDrawer').then(m => ({ default: m.SettingsDrawer })))

const params = new URLSearchParams(location.search)
const emptyHand = { x: 0.5, y: 0.5, present: false, gesture: 'idle' }
const mediaUrl = (assetId, size) => '/media/' + encodeURIComponent(assetId) + '/' + size
let sceneModule
const loadScene = () => sceneModule ??= import('@tree/renderer')

// Dev only: ?locked shows the password gate without a server; any password but "wrong" unlocks the fixture.
const devLocked = import.meta.env.DEV && params.has('locked')
const loadFixture = async () => {
  const name = params.get('fixture') || 'default'
  const response = await fetch('/fixtures/' + encodeURIComponent(name) + '.json')
  return response.ok ? response.json() : null
}

async function loadBoot() {
  if (window.__TREE_BOOT__) return window.__TREE_BOOT__
  if (devLocked) return { locked: true, canEdit: false }
  if (window.__TREE__) return { locked: false, config: window.__TREE__ }
  // Dev mode: try local server first, fall back to fixture when running viewer standalone.
  try {
    const res = await api('/api/config')
    return { locked: false, canEdit: res.canEdit !== false, config: res.config }
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      return {
        locked: true,
        canEdit: false,
      }
    }
  }
  if (import.meta.env.DEV) {
    const config = await loadFixture()
    if (config) return { locked: false, canEdit: true, config }
  }
  return { locked: false, canEdit: true, config: {} }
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

const MAX_PHOTOS = 50

function Gallery({ photos, open, onConfigUpdate }) {
  const inputRef = useRef(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const queue = useRef(Promise.resolve())
  const count = useRef(photos.length)
  count.current = photos.length

  function addFiles(files) {
    setError('')
    const room = MAX_PHOTOS - count.current
    const picked = files.filter(f => f.type.startsWith('image/') || /\.(heic|heif|jpe?g|png|webp|gif)$/i.test(f.name))
    const accepted = picked.slice(0, Math.max(0, room))
    if (picked.length < files.length) setError('部分非图片文件已跳过。')
    else if (accepted.length < picked.length) setError(`相册最多 ${MAX_PHOTOS} 张，超出部分未上传。`)
    accepted.forEach((file, idx) => {
      queue.current = queue.current.then(async () => {
        setBusy(`正在处理第 ${idx + 1}/${accepted.length} 张…`)
        let ImageErrorCtor = null
        try {
          const imgMod = await import('./editor/image')
          ImageErrorCtor = imgMod.ImageError
          const { thumb, large, ext } = await imgMod.processPhoto(file)
          const form = new FormData()
          form.set('thumb', thumb, `thumb.${ext}`)
          form.set('large', large, `large.${ext}`)
          const uploaded = await upload('/api/media/photo', form, p => {
            setBusy(`正在上传第 ${idx + 1}/${accepted.length} 张（${Math.round(p * 100)}%）`)
          })
          const saved = await api('/api/photos', { method: 'POST', json: { assetId: uploaded.assetId, caption: '' } })
          onConfigUpdate(safeResolveConfig(saved.config).config)
        } catch (err) {
          const why = (ImageErrorCtor && err instanceof ImageErrorCtor)
            ? '浏览器无法读取该图片，请换一张再试'
            : err instanceof ApiError && err.code === 'photo_limit_exceeded'
              ? `相册已达 ${MAX_PHOTOS} 张上限`
              : err instanceof ApiError && err.code === 'file_too_large'
                ? '照片超过 20MB 上限'
                : '上传失败，请检查网络后再试'
          setError(`「${file.name}」${why}。`)
        } finally {
          if (idx === accepted.length - 1) setBusy('')
        }
      })
    })
  }

  const full = photos.length >= MAX_PHOTOS
  return (
    <div className="gallery-panel">
      <div className="gallery-toolbar">
        <span className="gallery-count">共 {photos.length} / {MAX_PHOTOS} 张</span>
        <button
          type="button"
          className="gallery-upload-btn"
          disabled={full || Boolean(busy)}
          onClick={() => inputRef.current?.click()}
        >
          <Upload size={15} />
          <span>{busy || (full ? '相册已满' : '上传照片')}</span>
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={e => { addFiles([...(e.target.files ?? [])]); e.target.value = '' }}
        />
      </div>
      {error && <p className="gallery-upload-error" role="alert">{error}</p>}
      {!photos.length
        ? <p className="gallery-empty">相册里还没有照片，点右上角即可上传。</p>
        : (
          <div className="gallery-grid">
            {photos.map((photo, index) => (
              <figure className="gallery-item" key={photo.assetId} onClick={() => open(index)}>
                <img src={mediaUrl(photo.assetId, 'thumb')} alt={photo.caption || `照片 ${index + 1}`} loading="lazy" />
                {photo.caption && <figcaption>{photo.caption}</figcaption>}
              </figure>
            ))}
          </div>
        )}
    </div>
  )
}

function Help({ canEdit }) {
  return (
    <div className="help-list">
      <p><Mouse size={19} /><span><strong>鼠标与触控</strong>拖动屏幕可环绕欣赏圣诞树，滚轮或双指缩放视野，长按画面可让光粒子绽放。</span></p>
      <p><Images size={19} /><span><strong>回忆相册</strong>点击树上的任意照片可放大查看，左右滑动、拖动或按 ← → 可切换上一张、下一张，在「回忆相册」中可以直接上传新照片挂到树上。</span></p>
      {canEdit && <p><SlidersHorizontal size={19} /><span><strong>实时装扮</strong>点击底部「装扮」按钮可随时调整主题、天空、星尘、文字、照片与背景音乐，改动会实时生效并自动保存。</span></p>}
      <p><EyeOff size={19} /><span><strong>重播与隐藏</strong>「重播开场」会从头播放开场动画；「隐藏界面」收起所有文字和按钮，只留它自己，再点一次即可恢复。</span></p>
      <p><Hand size={19} /><span><strong>手势控制</strong>开启摄像头后，用食指移动光标，张开手掌或捏合绽放星光，张开手掌或握拳左右移动可旋转圣诞树，查看照片时捏合可关闭。</span></p>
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
  const [canEdit, setCanEdit] = useState(initialBoot.canEdit !== false && !initialBoot.locked)
  const [config, setConfig] = useState(() => {
    const resolved = safeResolveConfig(initialBoot.config ?? {}).config
    const requestedTrack = findBuiltinTrackBySlug(params.get('track'))
    if (!requestedTrack) return resolved
    const rest = resolved.audio.tracks.filter(t => t.assetId !== requestedTrack.assetId)
    return {
      ...resolved,
      audio: {
        ...resolved.audio,
        tracks: [{ assetId: requestedTrack.assetId, title: requestedTrack.title }, ...rest].slice(0, 5),
      },
    }
  })
  // Password-protected trees show the black password gate first; the 3D opening starts once it has faded.
  const [gate, setGate] = useState(Boolean(initialBoot.locked))
  const [revealing, setRevealing] = useState(!initialBoot.locked)
  // True until the renderer reports the end of its opening; the page's controls stay hidden meanwhile.
  const [opening, setOpening] = useState(true)
  const [panel, setPanel] = useState(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [saveState, setSaveState] = useState('idle')
  const [mode, setMode] = useState('tree')
  // 隐藏界面: every text and button but the one that brings them back.
  const [bare, setBare] = useState(false)
  const [tracking, setTracking] = useState(false)
  const [cameraStatus, setCameraStatus] = useState('off')
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState(false)
  const [trackIndex, setTrackIndex] = useState(0)
  const [photoIndex, setPhotoIndex] = useState(null)
  const shouldPreload = !params.has('preview')
  const [engineReady, setEngineReady] = useState(false)
  const [worldReady, setWorldReady] = useState(!shouldPreload)
  const [loadProgress, setLoadProgress] = useState(shouldPreload ? 0.08 : 1)
  const [loaderState, setLoaderState] = useState(shouldPreload && !initialBoot.locked ? 'loading' : 'gone')
  const loaderTimer = useRef(null)
  const gateRef = useRef(gate)
  gateRef.current = gate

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
    // Locked pages keep the title the server put in the boot payload (also the share-card title).
    document.title = (locked ? initialBoot.intro?.pageTitle : text.pageTitle) || 'Merry Christmas'
  }, [locked, text.pageTitle])

  useEffect(() => { loadTextFont(text.font) }, [text.font])

  // Start fetching the 3D renderer immediately (even behind the password gate) so unlock feels instant.
  useEffect(() => {
    let cancelled = false
    loadScene().then(() => {
      if (cancelled) return
      setEngineReady(true)
      if (shouldPreload) setLoadProgress(prev => Math.max(prev, 0.5))
    }).catch(() => {})
    return () => { cancelled = true }
  }, [shouldPreload])

  useEffect(() => () => clearTimeout(loaderTimer.current), [])

  // Mount and warm up the 3D world as soon as unlocked (even while the password gate is still fading out).
  useEffect(() => {
    if (locked) return
    let cancelled = false
    const bump = value => setLoadProgress(prev => Math.max(prev, Math.min(1, value)))
    const showStandaloneLoader = shouldPreload && !gateRef.current
    if (shouldPreload) {
      clearTimeout(loaderTimer.current)
      setWorldReady(false)
      if (showStandaloneLoader) setLoaderState('loading')
      bump(0.12)
    } else {
      setWorldReady(true)
    }
    loadScene().then(({ createWorld }) => {
      if (cancelled || !view.current) return
      setEngineReady(true)
      if (shouldPreload) bump(0.5)
      world.current = createWorld(view.current, latestConfig.current, {
        mode: 'view',
        lite,
        hand,
        audio: level,
        onStatus: setStatus,
        onOpenPhoto: id => openPhoto.current(id),
        resolveAsset: mediaUrl,
        layout: sceneLayout,
        opening: !params.has('preview'),
        preload: shouldPreload,
        autoStart: !gateRef.current,
        onProgress: p => {
          if (!cancelled && shouldPreload) bump(0.5 + p * 0.5)
        },
        onReady: () => {
          if (cancelled) return
          bump(1)
          setWorldReady(true)
          if (!showStandaloneLoader) return
          setLoaderState('leaving')
          const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
          loaderTimer.current = setTimeout(() => setLoaderState('gone'), reduce ? 0 : 560)
        },
        onOpeningEnd: () => setOpening(false),
      })
      world.current.setMode(mode)
      if (!gateRef.current) world.current.start()
      if (import.meta.env.DEV) window.__world = world.current
    }).catch(err => {
      if (cancelled) return
      console.error(err)
      setError(true)
      setWorldReady(true)
      setOpening(false)
      setLoaderState('gone')
    })
    return () => {
      cancelled = true
      clearTimeout(loaderTimer.current)
      world.current?.dispose()
      world.current = null
    }
  }, [locked, lite, shouldPreload])

  useEffect(() => {
    if (revealing && !locked) world.current?.start()
  }, [revealing, locked])

  useEffect(() => {
    if (!locked) world.current?.apply(config)
  }, [config, locked])

  useEffect(() => {
    world.current?.setMode(mode)
  }, [mode])

  // A password tree's submit is the visitor's first tap, so the music can start as the opening does.
  useEffect(() => {
    if (revealing && !locked) sound.unlock()
  }, [revealing, locked])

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

  const handleApplyPreset = useCallback(next => {
    clearTimeout(saveTimer.current)
    pendingConfig.current = next
    setConfig(next)
    setSaveState('saved')
  }, [])

  const handleRemoveMedia = useCallback(assetId => {
    api(`/api/media/${encodeURIComponent(assetId)}`, { method: 'DELETE' }).catch(err => {
      console.error('Failed to delete media:', err)
    })
  }, [])

  const handleSubmitPassword = useCallback(async password => {
    try {
      const res = devLocked
        ? await new Promise((resolve, reject) => setTimeout(async () => password === 'wrong' ? reject(new Error()) : resolve({ config: await loadFixture() }), 400))
        : await api('/api/unlock', { method: 'POST', json: { password } })
      const resolved = safeResolveConfig(res.config ?? {}).config
      setConfig(resolved)
      setCanEdit(Boolean(res.canEdit))
      setLocked(false)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'too_many_attempts') {
        throw new Error('尝试次数太多，请稍后再试')
      }
      throw new Error('密码不正确，请再试一次')
    }
  }, [])

  const photoOpenRef = useRef(false)
  photoOpenRef.current = photoIndex !== null
  const handleHandPinch = useCallback(() => {
    if (!photoOpenRef.current) return false
    setPhotoIndex(null)
    return true
  }, [])

  function toggleHand() {
    setCameraStatus(tracking ? 'off' : 'loading')
    setTracking(!tracking)
  }

  // Keep audio synced when the active track changes (e.g. picking a built-in song in the drawer).
  const activeTrackUrl = !locked && track ? trackUrl(track) : undefined
  const prevTrackUrl = useRef(activeTrackUrl)
  useEffect(() => {
    if (prevTrackUrl.current === activeTrackUrl) return
    prevTrackUrl.current = activeTrackUrl
    if (activeTrackUrl && sound.playing) sound.restart()
  }, [activeTrackUrl, sound.playing])

  function replayOpening() {
    if (!world.current) return
    setMode('tree')
    setOpening(true)
    sound.restart()
    world.current.replayOpening()
  }

  function toggleBare() {
    setDrawerOpen(false)
    setBare(!bare)
  }

  const gestureLabel = { idle: '静待星光', burst: '绽放', hover: '悬停' }[status]
  const wish = text.name ? <><strong>{text.name}</strong>，{text.message}</> : text.message

  return (
    <div
      className="app"
      data-lite={lite}
      data-opening={opening}
      data-bare={bare}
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
            <div className="hero-copy" data-font={text.font}>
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
            {canEdit && (
              <button onClick={() => setDrawerOpen(open => !open)} aria-pressed={drawerOpen}>
                <SlidersHorizontal size={20} /><span>装扮</span>
              </button>
            )}
            <button onClick={replayOpening}><RotateCcw size={20} /><span>重播开场</span></button>
            <button className="dock-bare" onClick={toggleBare}>
              {bare ? <Eye size={20} /> : <EyeOff size={20} />}<span>{bare ? '显示界面' : '隐藏界面'}</span>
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
          {tracking && (
            <Suspense fallback={null}>
              <HandController currentHand={hand} onStatus={setCameraStatus} onPinch={handleHandPinch} />
            </Suspense>
          )}
          {error && (
            <div className="world-error" role="alert">
              <Aperture size={21} /> 当前设备无法打开 3D 场景。请检查浏览器的 WebGL 支持。<a href="?lite">试用轻量模式</a>
            </div>
          )}
          {photoIndex !== null && photos[photoIndex] && (
            <Suspense fallback={null}>
              <PhotoViewer
                photos={photos}
                index={photoIndex}
                setIndex={setPhotoIndex}
                close={() => setPhotoIndex(null)}
                mediaUrl={mediaUrl}
              />
            </Suspense>
          )}
          {panel && (
            <Panel key={panel} kind={panel} close={() => setPanel(null)}>
              {panel === 'gallery' && <Gallery photos={photos} open={setPhotoIndex} onConfigUpdate={setConfig} />}
              {panel === 'help' && <Help canEdit={canEdit} />}
            </Panel>
          )}
          {canEdit && drawerOpen && (
            <Suspense fallback={null}>
              <SettingsDrawer
                config={config}
                edit={edit}
                onApplyPreset={handleApplyPreset}
                saveState={saveState}
                onRetrySave={() => persist(pendingConfig.current ?? config)}
                onRemoveMedia={handleRemoveMedia}
                onClose={() => setDrawerOpen(false)}
                onReplayOpening={replayOpening}
              />
            </Suspense>
          )}
        </>
      )}
      {revealing && !locked && loaderState !== 'gone' && (
        <div
          className={'scene-loader' + (loaderState === 'leaving' ? ' is-leaving' : '')}
          role="status"
          aria-live="polite"
          aria-label="正在点亮星光"
        >
          <div className="scene-loader-inner">
            <span className="scene-loader-label">正在点亮星光</span>
            <div className="scene-loader-track" aria-hidden="true">
              <span className="scene-loader-bar" style={{ transform: `scaleX(${loadProgress})` }} />
            </div>
            <span className="scene-loader-pct">{Math.round(loadProgress * 100)}%</span>
          </div>
        </div>
      )}
      {gate && (
        <Gate
          onSubmitPassword={handleSubmitPassword}
          onDone={() => { setGate(false); setRevealing(true) }}
          progress={loadProgress}
          engineReady={engineReady}
          ready={worldReady}
        />
      )}
      {revealing && opening && loaderState !== 'loading' && !error && (
        <button type="button" className="opening-skip" onClick={() => world.current?.skipOpening()}>跳过</button>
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
