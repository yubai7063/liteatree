import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { ArrowRight, Ban, CalendarClock, ChevronLeft, CircleCheck, CircleX, KeyRound, LoaderCircle, Server, TreePine } from 'lucide-react'
import { checkSubdomainFormat } from '@tree/config'
import desktopScene from '@tree/ui/assets/tree-desktop.webp'
import mobileScene from '@tree/ui/assets/tree-mobile.webp'
import { api, ApiError, getMeta, type Meta } from '../api'
import { cnDate } from '../format'
import { Msg } from '../ui/kit'
import './auth.css'

// auth.html: token login, then activation steps 2–4 (ARCHITECTURE §4.3). Nothing is saved until the last step.

const ALPHABET = /[^23456789ABCDEFGHJKMNPQRSTUVWXYZ]/g
/** Upper-cases, drops look-alike letters, and inserts the dashes as you type or paste. */
export function formatToken(raw: string) {
  const body = raw.toUpperCase().replace(/^\s*XMAS-?/, '').replace(ALPHABET, '').slice(0, 16)
  return body ? 'XMAS-' + body.match(/.{1,4}/g)!.join('-') : ''
}

/** Opens the shop in a centred phone-sized popup; falls back to a new tab when popups are blocked or unsupported (phones, WeChat). */
function openBuy(url: string) {
  const w = 420, h = 760
  const narrow = window.matchMedia('(max-width: 760px)').matches || /MicroMessenger/i.test(navigator.userAgent)
  if (!narrow) {
    const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - w) / 2))
    const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - h) / 2))
    const popup = window.open(url, 'tree-buy', `popup=yes,width=${w},height=${h},left=${left},top=${top}`)
    if (popup) {
      popup.opener = null
      popup.focus()
      return
    }
  }
  const tab = window.open(url, '_blank')
  if (tab) tab.opener = null
  else location.href = url
}

type LoginError = 'token_invalid' | 'token_revoked' | 'rate_limited' | 'activation_closed' | 'activation_expired' | 'network'

export function AuthPage() {
  const navigate = useNavigate()
  const [meta, setMeta] = useState<Meta | null>(null)
  const [panel, setPanel] = useState<'login' | 'activate'>('login')
  const [step, setStep] = useState(2)
  const [token, setToken] = useState('')
  const [error, setError] = useState<LoginError | null>(null)
  const [busy, setBusy] = useState(false)
  const [orderNo, setOrderNo] = useState('')
  const [sub, setSub] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [activateError, setActivateError] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    getMeta().then(setMeta).catch(() => {})
    // Already signed in (30-day session): straight to the console.
    api('/api/site').then(() => navigate('/', { replace: true })).catch(() => {})
  }, [])
  useEffect(() => heading.current?.focus(), [panel, step])

  async function login(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const { state } = await api<{ state: 'ready' | 'activate' }>('/api/auth/login', { method: 'POST', json: { token } })
      if (state === 'ready') navigate('/', { replace: true })
      else {
        setPanel('activate')
        setStep(2)
      }
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'network'
      setError((['token_invalid', 'token_revoked', 'rate_limited', 'activation_closed'].includes(code) ? code : 'network') as LoginError)
    } finally {
      setBusy(false)
    }
  }

  async function activate() {
    if (busy) return
    setBusy(true)
    setActivateError(null)
    try {
      await api('/api/activate', { method: 'POST', json: { orderNo: orderNo.trim(), subdomain: sub, agreed: true } })
      navigate('/', { replace: true })
    } catch (err) {
      const e = err instanceof ApiError ? err : new ApiError(0, 'network')
      if (e.code === 'activation_expired') {
        setPanel('login')
        setError('activation_expired')
      } else if (e.code === 'activation_closed') {
        setPanel('login')
        setError('activation_closed')
      } else if (e.code === 'subdomain_unavailable') {
        setStep(3)
        setActivateError(e.extra.reason === 'taken' ? '这个地址刚刚被别人用了，换一个吧。' : '这个地址不能使用，换一个吧。')
      } else setActivateError('网络好像断了，再点一次试试。')
    } finally {
      setBusy(false)
    }
  }

  const domain = meta?.domain ?? location.hostname.replace(/^admin\./, '')
  const shutdown = meta?.shutdownAt ? cnDate(meta.shutdownAt) : null

  return (
    <div className="auth" style={{ '--scene-d': `url(${desktopScene})`, '--scene-m': `url(${mobileScene})` } as React.CSSProperties}>
      <div className="scene" role="img" aria-label="示例圣诞树" />
      <div className="shade" />
      <a className="wm" href={`//${domain}${location.port ? ':' + location.port : ''}/`}>
        <span className="ring"><TreePine className="ico s" aria-hidden /></span>点亮一棵树
      </a>

      <div className="side">
        {panel === 'login' ? (
          <form className="card" onSubmit={login} noValidate>
            <h1 ref={heading} tabIndex={-1}>欢迎回来</h1>
            <p className="lede">输入你买到的 token，进入控制台。第一次使用的话，接下来会带你完成激活。</p>
            <div className="stack">
              <div className="field">
                <label htmlFor="tk">token</label>
                <input id="tk" className={'input mono big' + (error === 'token_invalid' || error === 'token_revoked' ? ' is-bad' : '')}
                  autoComplete="off" spellCheck={false} autoCapitalize="characters" placeholder="XMAS-XXXX-XXXX-XXXX-XXXX"
                  maxLength={24} value={token} onChange={e => { setToken(formatToken(e.target.value)); setError(null) }}
                  aria-describedby="tk-hint" aria-invalid={error === 'token_invalid' || error === 'token_revoked'} />
                <span className="hint" id="tk-hint">在你购买的平台订单或聊天记录里，以 XMAS- 开头。</span>
              </div>
              {error === 'token_invalid' && <Msg tone="bad">没有找到这个 token。检查一下有没有输错，或者直接从订单里复制粘贴。</Msg>}
              {error === 'token_revoked' && <Msg tone="bad">这个 token 已经失效，可能是被重置过。请用最新的 token 登录；找不到的话，把<b>订单号</b>发给卖家，可以补发。</Msg>}
              {error === 'rate_limited' && <Msg tone="warn">尝试次数太多了，请过一分钟再试。</Msg>}
              {error === 'activation_closed' && <Msg tone="warn" icon={CalendarClock}>
                {shutdown ? <>服务将于 {shutdown}关闭，</> : null}新的 token <b>已停止激活</b>。已经激活过的 token 仍然可以登录。
              </Msg>}
              {error === 'activation_expired' && <Msg tone="warn">激活超过 30 分钟没有完成，请重新输入 token。</Msg>}
              {error === 'network' && <Msg tone="bad">网络好像断了，检查一下再试。</Msg>}
              <div className="actions">
                {meta?.buyUrl ? <button type="button" className="btn buy" onClick={() => openBuy(meta.buyUrl)}>购买</button> : null}
                <button className="btn primary" disabled={token.length !== 24 || busy}>
                  {busy ? <LoaderCircle className="ico s spin" aria-hidden /> : null}进入控制台<ArrowRight className="ico s" aria-hidden />
                </button>
              </div>
            </div>
            <div className="foot">
              <span>登录后 30 天内不用再输入。在别人的设备上用完，记得到「站点」里退出。</span>
            </div>
          </form>
        ) : (
          <form className="card" onSubmit={e => e.preventDefault()} noValidate>
            <div className="steps" aria-hidden="true">{[1, 2, 3, 4].map(n => <i key={n} className={n <= step ? 'on' : ''} />)}</div>
            <div className="stepline">
              <button type="button" className="back" onClick={() => (step > 2 ? setStep(step - 1) : setPanel('login'))}>
                <ChevronLeft className="ico s" aria-hidden />上一步
              </button>
              <b className="num">第 {step} 步，共 4 步</b>
            </div>

            {step === 2 && <>
              <h1 ref={heading} tabIndex={-1}>填写订单号</h1>
              <p className="lede">token 有效，还差三步。订单号用来在你弄丢 token 时找回它。</p>
              <div className="stack">
                <div className="field">
                  <label htmlFor="ord">订单号</label>
                  <input id="ord" className="input big mono-plain" autoComplete="off" placeholder="购买平台上的订单编号" maxLength={64}
                    value={orderNo} onChange={e => setOrderNo(e.target.value)} />
                  <span className="hint">在购买平台的「我的订单」里，点开这笔订单就能看到。只用于找回，不会公开。</span>
                </div>
                <div className="actions">
                  <button className="btn primary" disabled={orderNo.trim().length < 6} onClick={() => setStep(3)}>下一步</button>
                </div>
              </div>
            </>}

            {step === 3 && <SubdomainStep domain={domain} value={sub} onChange={v => { setSub(v); setActivateError(null) }}
              error={activateError} onNext={() => setStep(4)} headingRef={heading} />}

            {step === 4 && <>
              <h1 ref={heading} tabIndex={-1}>开始之前，请读一下</h1>
              <p className="lede">这是一项只在这个冬天运行的服务。</p>
              <div className="stack">
                <ul className="terms">
                  <li><CalendarClock className="ico s" aria-hidden /><span>服务预计 <b>{shutdown ?? '2027 年 2 月底'}</b>关闭，关闭后<b>全部数据会被销毁</b>。在那之前，可以随时把你的树导出成离线包。</span></li>
                  <li><Server className="ico s" aria-hidden /><span>你的照片、音乐和文字存放在香港的服务器上。</span></li>
                  <li><Ban className="ico s" aria-hidden /><span>禁止上传违法内容，违规页面会被下线。</span></li>
                  <li><KeyRound className="ico s" aria-hidden /><span>token 是你唯一的登录凭证，请妥善保管，不要发给别人。</span></li>
                </ul>
                <div className="recap">
                  <div><span>订单号</span><b>{orderNo.trim()}</b></div>
                  <div><span>地址</span><b>{sub}.{domain}</b></div>
                </div>
                <label className="agree"><input type="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)} /><span>我已阅读并同意以上服务说明</span></label>
                {activateError && <Msg tone="bad">{activateError}</Msg>}
                <div className="actions">
                  <button className="btn primary" disabled={!agreed || busy} onClick={activate}>
                    {busy ? <LoaderCircle className="ico s spin" aria-hidden /> : null}开始装扮我的树<ArrowRight className="ico s" aria-hidden />
                  </button>
                </div>
                <p className="hint" style={{ margin: '-6px 0 0' }}>会先用「极光雪山」主题帮你生成一份草稿，进去后随时可以换。</p>
              </div>
            </>}
          </form>
        )}
      </div>
    </div>
  )
}

type Check = { state: 'idle' } | { state: 'wait' } | { state: 'ok' } | { state: 'bad'; text: React.ReactNode; suggest?: string[] }

function SubdomainStep({ domain, value, onChange, error, onNext, headingRef }: {
  domain: string; value: string; onChange: (v: string) => void; error: string | null; onNext: () => void
  headingRef: React.RefObject<HTMLHeadingElement | null>
}) {
  const [check, setCheck] = useState<Check>({ state: 'idle' })
  const seq = useRef(0)

  useEffect(() => {
    const v = value
    const n = ++seq.current
    if (!v) return setCheck({ state: 'idle' })
    if (v.length < 3) return setCheck({ state: 'bad', text: '至少要 3 位' })
    const local = checkSubdomainFormat(v)
    if (local === 'format') return setCheck({ state: 'bad', text: '只能用小写字母、数字和连字符，不能以连字符开头或结尾，也不能连用两个连字符' })
    if (local === 'reserved') return setCheck({ state: 'bad', text: '这是平台保留的名字，换一个吧' })
    setCheck({ state: 'wait' })
    const timer = setTimeout(async () => {
      try {
        const res = await api<{ available: boolean; reason?: string }>('/api/subdomains/' + encodeURIComponent(v))
        if (n !== seq.current) return
        if (res.available) setCheck({ state: 'ok' })
        else if (res.reason === 'taken') {
          const base = v.slice(0, 23)
          setCheck({ state: 'bad', text: <><b className="mono">{v}</b> 已经被用了</>, suggest: [base + '-xmas', base + '2026', 'to-' + base.slice(0, 26)] })
        } else if (res.reason === 'reserved') setCheck({ state: 'bad', text: '这是平台保留的名字，换一个吧' })
        else setCheck({ state: 'bad', text: '这个地址不能使用，换一个吧' })
      } catch (err) {
        if (n !== seq.current) return
        setCheck({ state: 'bad', text: err instanceof ApiError && err.code === 'rate_limited' ? '检查得太频繁了，稍等几秒' : '暂时检查不了，稍后再试' })
      }
    }, 420)
    return () => clearTimeout(timer)
  }, [value])

  return <>
    <h1 ref={headingRef} tabIndex={-1}>给你的树起个地址</h1>
    <p className="lede">别人会通过这个地址打开你的圣诞树。</p>
    <div className="stack">
      <div className="field">
        <label htmlFor="sd">地址</label>
        <div className="sub">
          <input id="sd" autoComplete="off" spellCheck={false} autoCapitalize="off" maxLength={30} value={value}
            onChange={e => onChange(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} aria-describedby="sd-check sd-hint" />
          <span>.{domain}</span>
        </div>
        <div className={'check ' + (check.state === 'idle' ? '' : check.state)} id="sd-check" role="status" aria-live="polite">
          {check.state === 'wait' && <><LoaderCircle className="ico s spin" aria-hidden /><span>正在检查…</span></>}
          {check.state === 'ok' && <><CircleCheck className="ico s" aria-hidden /><span>可以使用</span></>}
          {check.state === 'bad' && <><CircleX className="ico s" aria-hidden /><span>{check.text}</span></>}
        </div>
        {check.state === 'bad' && check.suggest && (
          <div className="sugg">
            <span className="hint" style={{ width: '100%' }}>试试这些：</span>
            {check.suggest.map(s => <button type="button" key={s} className="btn sm" onClick={() => onChange(s)}>{s}</button>)}
          </div>
        )}
        <span className="hint" id="sd-hint">3–30 位，可用小写字母、数字和连字符。选好之后暂时不能修改，请确认拼写。</span>
      </div>
      {error && <Msg tone="bad">{error}</Msg>}
      <div className="actions"><button className="btn primary" disabled={check.state !== 'ok'} onClick={onNext}>用这个地址</button></div>
    </div>
  </>
}
