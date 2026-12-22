import { useEffect, useRef, useState } from 'react'

// Password-protected trees open on a black screen with only the password field. Once the password is
// accepted the field fades out, the screen stays black for a beat, and onDone hands over to the 3D opening.
const FADE_MS = 1100
const HOLD_MS = 500

export function Gate({ onSubmitPassword, onDone }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [leaving, setLeaving] = useState(false)
  const timer = useRef(null)
  const done = useRef(onDone)
  done.current = onDone

  useEffect(() => () => clearTimeout(timer.current), [])

  async function submit(event) {
    event.preventDefault()
    if (busy || leaving || !password.trim()) return
    setBusy(true)
    setError('')
    try {
      await onSubmitPassword(password)
      setLeaving(true)
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
      timer.current = setTimeout(() => done.current(), reduce ? 0 : FADE_MS + HOLD_MS)
    } catch (err) {
      setError(err?.message || '密码不正确，请再试一次')
      setBusy(false)
    }
  }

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
          disabled={busy}
          autoFocus
          onChange={e => { setPassword(e.target.value); if (error) setError('') }}
        />
        <p id="gate-error" className="gate-error" role="alert">{error}</p>
      </form>
    </section>
  )
}
