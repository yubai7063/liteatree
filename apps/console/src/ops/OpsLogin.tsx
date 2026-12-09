import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ChevronLeft, Eye, EyeOff, LoaderCircle, TreePine } from 'lucide-react'
import { api, ApiError } from '../api'
import { Msg } from '../ui/kit'

// auth.html 「运营登录」: password, then the authenticator's 6-digit code.

export function OpsLogin({ onDone }: { onDone: (username: string) => void }) {
  const [step, setStep] = useState<1 | 2>(1)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [peek, setPeek] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const otp = useRef<HTMLInputElement>(null)
  const [focused, setFocused] = useState(false)
  useEffect(() => { if (step === 2) otp.current?.focus() }, [step])

  const message = (err: unknown) => {
    const code = err instanceof ApiError ? err.code : 'network'
    return {
      bad_credentials: '账号或密码不对。',
      bad_code: '动态码不对或已过期。等验证器刷新出新的一组再试。',
      login_expired: '登录超时了，请重新输入密码。',
      rate_limited: '尝试次数太多了，请过一分钟再试。',
    }[code] ?? '网络好像断了，检查一下再试。'
  }

  async function login(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api('/api/ops/login', { method: 'POST', json: { username, password } })
      setPassword('')
      setStep(2)
    } catch (err) {
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }

  async function verify(e?: FormEvent) {
    e?.preventDefault()
    if (code.length !== 6 || busy) return
    setBusy(true)
    setError(null)
    try {
      const res = await api<{ username: string }>('/api/ops/totp', { method: 'POST', json: { code } })
      onDone(res.username)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'login_expired') setStep(1)
      setError(message(err))
      setCode('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="ops-login">
      <form className="card" onSubmit={step === 1 ? login : verify} noValidate>
        <div className="wm"><span className="ring"><TreePine className="ico s" aria-hidden /></span><div>点亮一棵树<small>运营后台</small></div></div>
        {step === 1 ? <>
          <h1>登录</h1>
          <p className="lede">使用管理员账号登录。</p>
          <div className="stack">
            <div className="field"><label htmlFor="ou">账号</label>
              <input id="ou" className="input" autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} /></div>
            <div className="field"><label htmlFor="op">密码</label>
              <div className="pw">
                <input id="op" className="input" type={peek ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
                <button type="button" aria-label={peek ? '隐藏密码' : '显示密码'} onClick={() => setPeek(!peek)}>
                  {peek ? <EyeOff className="ico s" aria-hidden /> : <Eye className="ico s" aria-hidden />}
                </button>
              </div>
            </div>
            {error && <Msg tone="bad">{error}</Msg>}
            <div className="actions"><button className="btn primary" disabled={!username || !password || busy}>
              {busy && <LoaderCircle className="ico s spin" aria-hidden />}下一步</button></div>
          </div>
        </> : <>
          <button type="button" className="back" onClick={() => { setStep(1); setError(null); setCode('') }}><ChevronLeft className="ico s" aria-hidden />换个账号</button>
          <h1>二次验证</h1>
          <p className="lede">打开身份验证器，输入 <b>{username}</b> 的 6 位动态码。</p>
          <div className="stack">
            <label className={'otp' + (error ? ' is-bad' : '')} aria-label="6 位动态码">
              <input ref={otp} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
                onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
                onChange={e => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(null) }} />
              {[0, 1, 2, 3, 4, 5].map(i => <span key={i} className={focused && i === Math.min(code.length, 5) ? 'cur' : ''}>{code[i] ?? ''}</span>)}
            </label>
            {error && <Msg tone="bad">{error}</Msg>}
            <div className="actions"><button className="btn primary" disabled={code.length !== 6 || busy}>
              {busy && <LoaderCircle className="ico s spin" aria-hidden />}验证并进入</button></div>
            <p className="hint" style={{ margin: 0 }}>验证器丢失时，在服务器上运行 <code>pnpm ops:init</code> 重新绑定。</p>
          </div>
        </>}
      </form>
    </div>
  )
}
