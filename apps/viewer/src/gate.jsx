import { useEffect, useRef, useState } from 'react'

// Password-protected trees open on a black screen with the password field and a subtle preload bar.
// Once both the password is accepted AND the 3D scene finishes preloading, the form fades out,
// the screen stays black for a beat, and onDone hands over to the 3D opening.
const FADE_MS = 1100
const HOLD_MS = 500

export function Gate({ onSubmitPassword, onDone, progress = 0, engineReady = false, ready = false }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [unlocked, setUnlocked] = useState(false)
  const [error, setError] = useState('')
  const [leaving, setLeaving] = useState(false)
  const timer = useRef(null)
  const done = useRef(onDone)
  done.current = onDone

  useEffect(() => () => clearTimeout(timer.current), [])

  useEffect(() => {
    if (!unlocked || !ready || leaving) return
    setLeaving(true)
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    timer.current = setTimeout(() => done.current(), reduce ? 0 : FADE_MS + HOLD_MS)
  }, [unlocked, ready, leaving])

  async function submit(event) {
    event.preventDefault()
    if (busy || unlocked || leaving || !password.trim()) return
    setBusy(true)
    setError('')
    try {
      await onSubmitPassword(password)
      setUnlocked(true)
    } catch (err) {
      setError(err?.message || '密码不正确，请再试一次')
      setBusy(false)
    }
  }

  const pct = Math.round(Math.max(0, Math.min(1, progress)) * 100)
  const statusText = unlocked
    ? (ready ? '准备就绪' : '正在加载场景…')
    : (engineReady ? '场景资源已就绪' : '正在预加载场景…')

  return (
    <section className="gate" aria-label="访问密码">
      <form className={'gate-form' + (leaving ? ' is-leaving' : '')} autoComplete="off" onSubmit={submit}>
        <input
          type="password"
          autoComplete="off"
          placeholder="输入访问密码"
          aria-label="访问密码"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'gate-error' : undefined}
          value={password}
          disabled={busy || unlocked}
          autoFocus
          onChange={e => { setPassword(e.target.value); if (error) setError('') }}
        />
        <p id="gate-error" className="gate-error" role="alert">{error}</p>
        <div className="gate-loader" role="status" aria-live="polite">
          <div className="scene-loader-track" aria-hidden="true">
            <span className="scene-loader-bar" style={{ transform: `scaleX(${Math.max(0, Math.min(1, progress))})` }} />
          </div>
          <div className="gate-loader-meta">
            <span>{statusText}</span>
            <span className="scene-loader-pct">{pct}%</span>
          </div>
        </div>
      </form>
    </section>
  )
}
