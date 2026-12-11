import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowRight, ChevronRight, Lock, Snowflake, VolumeX } from 'lucide-react'
import { random } from '@tree/renderer/random'
import { Title } from './title'

export function Intro({
  title = 'Merry Christmas',
  name,
  message,
  enterText,
  blocked,
  locked = false,
  onSubmitPassword,
  onUnlock,
  onReveal,
  onFinish,
}) {
  const canvasRef = useRef(null)
  const [ready, setReady] = useState(locked)
  const [closing, setClosing] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const timers = useRef([])
  const didClose = useRef(false)
  const callbacks = useRef(null)
  callbacks.current = { onUnlock, onReveal, onFinish }

  function finish(skip = false) {
    if (didClose.current) return
    didClose.current = true
    callbacks.current.onUnlock?.()
    callbacks.current.onReveal?.()
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (skip || reduce) {
      callbacks.current.onFinish?.()
      return
    }
    setClosing(true)
    timers.current.push(setTimeout(() => callbacks.current.onFinish?.(), 1300))
  }

  async function submitPassword(event) {
    event.preventDefault()
    event.stopPropagation()
    if (busy || !password.trim()) return
    setBusy(true)
    setError('')
    try {
      await onSubmitPassword(password)
      finish()
    } catch (err) {
      setError(err?.message || '密码不正确，请再试一次')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas.getContext('2d')
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    let width = 0, height = 0, scale = 1, frame = 0
    let pointerX = 0, pointerY = 0
    const start = performance.now(), rng = random(6196)
    const particles = Array.from({ length: 268 }, () => ({
      x: rng(), y: rng(), a: rng(), speed: 0.15 + rng() * 0.52, phase: rng() * Math.PI * 2,
      size: 0.6 + Math.pow(rng(), 5) * 5.2, glyph: rng() > 0.87, tint: rng() > 0.77,
    }))
    function size() {
      width = canvas.clientWidth
      height = canvas.clientHeight
      scale = Math.min(1.65, devicePixelRatio)
      canvas.width = Math.max(1, Math.round(width * scale))
      canvas.height = Math.max(1, Math.round(height * scale))
      context.setTransform(scale, 0, 0, scale, 0, 0)
      if (reduced) paint(start)
    }
    function paint(now) {
      if (!width || !height) return
      const time = (now - start) / 1000
      context.globalCompositeOperation = 'source-over'
      context.clearRect(0, 0, width, height)
      context.globalCompositeOperation = 'lighter'
      for (const p of particles) {
        const x = p.x * width + pointerX * p.a * 20 + Math.sin(time * 0.26 + p.phase) * 12
        const y = ((p.y + time * p.speed * 0.025) % 1) * height + pointerY * p.a * 14
        context.fillStyle = p.tint ? '#f3c88f' : '#b8fff0'
        context.globalAlpha = (0.23 + p.a * 0.65) * (0.64 + 0.36 * Math.sin(time * 0.77 + p.phase))
        if (p.glyph) {
          context.font = (5 + p.size * 2.15) + 'px Georgia'
          context.fillText('✦', x, y)
        } else {
          context.beginPath()
          context.arc(x, y, p.size * 0.55, 0, Math.PI * 2)
          context.fill()
        }
      }
      context.globalAlpha = 1
      if (!reduced) frame = requestAnimationFrame(paint)
    }
    function pointer(event) {
      pointerX = event.clientX / innerWidth - 0.5
      pointerY = event.clientY / innerHeight - 0.5
    }
    window.addEventListener('resize', size)
    window.addEventListener('pointermove', pointer)
    size()
    if (!reduced) frame = requestAnimationFrame(paint)
    if (!locked) {
      timers.current.push(setTimeout(() => (reduced ? finish() : setReady(true)), reduced ? 1600 : 4400))
    }
    return () => {
      window.removeEventListener('resize', size)
      window.removeEventListener('pointermove', pointer)
      cancelAnimationFrame(frame)
      timers.current.forEach(clearTimeout)
    }
  }, [locked])

  return (
    <section
      className={'intro ' + (closing ? 'intro-closing' : '')}
      aria-label="圣诞开场动画"
      onClick={() => { if (!locked && ready) finish() }}
    >
      <canvas ref={canvasRef} aria-hidden="true" />
      {!locked && (
        <button className="intro-skip" onClick={event => { event.stopPropagation(); finish(true) }}>
          跳过 <ChevronRight size={15} />
        </button>
      )}
      <div className="intro-copy">
        <Snowflake className="intro-flake" size={36} strokeWidth={0.8} aria-hidden="true" />
        <h1><Title text={title} /></h1>
        <p>{name ? name + '，' : ''}{message}</p>
        <div className="intro-rule"><span>✦</span></div>
      </div>
      <div className="intro-enter" onClick={event => event.stopPropagation()}>
        {locked ? (
          <form className="intro-lock" onSubmit={submitPassword}>
            <div className={'intro-lock-row' + (error ? ' is-error' : '')}>
              <Lock size={15} className="intro-lock-icon" aria-hidden="true" />
              <input
                type="password"
                autoComplete="current-password"
                placeholder="输入访问密码"
                aria-label="访问密码"
                value={password}
                disabled={busy}
                autoFocus
                onChange={e => { setPassword(e.target.value); if (error) setError('') }}
              />
              <button type="submit" className="intro-lock-btn" disabled={busy || !password.trim()}>
                {busy ? '验证中…' : <><span>进入</span><ArrowRight size={14} /></>}
              </button>
            </div>
            {error && <p className="intro-lock-error" role="alert">{error}</p>}
          </form>
        ) : (
          ready && (
            <button onClick={event => { event.stopPropagation(); finish() }}>
              {blocked ? <VolumeX size={17} /> : <ArrowDown size={17} />}
              {blocked ? '点击任意处进入并开启音乐' : enterText}
              <ArrowRight size={16} />
            </button>
          )
        )}
      </div>
    </section>
  )
}
