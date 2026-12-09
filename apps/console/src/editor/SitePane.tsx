import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Download, Eye, EyeOff, KeyRound, Lock, LogOut, RotateCcw, TriangleAlert } from 'lucide-react'
import QRCode from 'qrcode'
import { api, ApiError } from '../api'
import { bytes, hostOf } from '../format'
import { CopyButton, Dialog, Msg, Switch } from '../ui/kit'
import type { Site } from './useSite'

export function SitePane({ site, onPassword, toast }: {
  site: Site
  onPassword: (hasPassword: boolean) => void
  toast: (text: string, tone?: 'ok' | 'bad') => void
}) {
  const navigate = useNavigate()
  const [qr, setQr] = useState<string | null>(null)
  const [resetting, setResetting] = useState(false)

  useEffect(() => {
    // White background and a quiet zone so WeChat's scanner reads it from a screenshot too.
    QRCode.toDataURL(site.url, { margin: 2, width: 480, color: { dark: '#071420', light: '#ffffff' }, errorCorrectionLevel: 'M' })
      .then(setQr).catch(() => setQr(null))
  }, [site.url])

  async function logout() {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {})
    navigate('/login', { replace: true })
  }

  const { used, limit, photos, audio } = site.storage
  const pct = (n: number) => `${Math.min(100, (n / limit) * 100).toFixed(1)}%`
  return <>
    <h3>站点</h3>
    <p className="lede">地址、隐私、分享和账号。</p>
    <section className="grp">
      <h4>分享</h4>
      <div className="share">
        <b>{hostOf(site.url)}</b>
        {qr ? <img className="qr" src={qr} alt={`${hostOf(site.url)} 的二维码`} /> : <div className="qr" />}
        <div className="field">
          <span className="hint">长按二维码保存，发到微信里就能直接打开。</span>
          <div className="btns">
            <CopyButton text={site.url} label="复制链接" />
            {qr && <a className="btn sm" href={qr} download={`${site.subdomain}-二维码.png`}><Download className="ico s" aria-hidden />保存二维码</a>}
          </div>
        </div>
      </div>
      {!site.published && <Msg tone="info">还没有发布过。发布之前，别人打开链接会看到「还在装扮中」。</Msg>}
    </section>
    <section className="grp">
      <h4>隐私</h4>
      <PasswordSetting hasPassword={site.hasPassword} onChange={onPassword} toast={toast} />
    </section>
    <section className="grp">
      <h4>存储空间</h4>
      <div className="store">
        <div className="row"><span className="num"><b>{bytes(used)}</b> <span className="hint">/ {bytes(limit)}</span></span><span className="hint num">剩余 {bytes(Math.max(0, limit - used))}</span></div>
        <div className="meter" role="img" aria-label={`照片 ${bytes(photos)}，音乐 ${bytes(audio)}`}>
          <i style={{ width: pct(photos), background: 'var(--gold)' }} /><i style={{ width: pct(audio), background: 'var(--aurora)' }} />
        </div>
        <div className="legend num"><span><i style={{ background: 'var(--gold)' }} />照片 {bytes(photos)}</span><span><i style={{ background: 'var(--aurora)' }} />音乐 {bytes(audio)}</span></div>
        <span className="hint">删掉的照片和音乐会在 24 小时内释放空间。</span>
      </div>
    </section>
    <section className="grp">
      <h4>账号</h4>
      <div className="row">
        <div className="t"><span>重置 token</span><span className="hint">生成新的 token，旧的立即失效。新 token 只显示一次，请保存好。</span></div>
        <button type="button" className="btn danger" onClick={() => setResetting(true)}><RotateCcw className="ico s" aria-hidden />重置</button>
      </div>
      <div className="row">
        <div className="t"><span>退出登录</span><span className="hint">在别人的设备上用完，记得退出。</span></div>
        <button type="button" className="btn quiet" onClick={logout}><LogOut className="ico s" aria-hidden />退出</button>
      </div>
    </section>
    {resetting && <ResetToken onClose={() => setResetting(false)} />}
  </>
}

function PasswordSetting({ hasPassword, onChange, toast }: {
  hasPassword: boolean; onChange: (v: boolean) => void; toast: (text: string, tone?: 'ok' | 'bad') => void
}) {
  const [on, setOn] = useState(hasPassword)
  const [value, setValue] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => setOn(hasPassword), [hasPassword])

  async function put(password: string | null) {
    setBusy(true)
    try {
      const res = await api<{ hasPassword: boolean }>('/api/site/password', { method: 'PUT', json: { password } })
      onChange(res.hasPassword)
      setValue('')
      toast(password ? '访问密码已保存。已经输过旧密码的访客需要重新输入。' : '访问密码已关闭，所有人都能打开页面。')
    } catch (err) {
      toast(err instanceof ApiError && err.code === 'invalid_password' ? '密码要 4–32 位。' : '没有保存成功，再试一次。', 'bad')
      if (!password) setOn(true)
    } finally {
      setBusy(false)
    }
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (value.length >= 4) put(value)
  }

  return <>
    <div className="row">
      <div className="t">
        <span><Lock className="ico s inline" aria-hidden />访问密码</span>
        <span className="hint">开启后，访客要输入密码才能看到页面、照片和音乐。</span>
      </div>
      <Switch label="访问密码" checked={on} disabled={busy} onChange={next => {
        setOn(next)
        if (!next && hasPassword) put(null)
      }} />
    </div>
    {on && (
      <form className="pw-row" onSubmit={submit}>
        <div className="pw">
          <input className="input" type={show ? 'text' : 'password'} minLength={4} maxLength={32} value={value} autoComplete="new-password"
            placeholder={hasPassword ? '已设置。输入新密码可以修改' : '4–32 位，发给 TA 时一起告诉 TA'} aria-label="访问密码"
            onChange={e => setValue(e.target.value)} />
          <button type="button" aria-label={show ? '隐藏密码' : '显示密码'} onClick={() => setShow(!show)}>
            {show ? <EyeOff className="ico s" aria-hidden /> : <Eye className="ico s" aria-hidden />}
          </button>
        </div>
        <button className="btn" disabled={value.length < 4 || busy}>保存</button>
      </form>
    )}
  </>
}

/** auth.html 「重置 token」: confirm, then show the new token once. */
function ResetToken({ onClose }: { onClose: () => void }) {
  const [token, setToken] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function reset() {
    setBusy(true)
    setFailed(false)
    try {
      setToken((await api<{ token: string }>('/api/auth/reset-token', { method: 'POST' })).token)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  if (!token) return (
    <Dialog onClose={onClose} labelledBy="rs1" locked={busy}>
      <div className="head">
        <span className="ic bad"><RotateCcw className="ico" aria-hidden /></span>
        <div><h2 id="rs1">重置 token？</h2><p>会生成一个新的 token，现在这个立刻作废。以后要用新的 token 登录，其他设备上的登录也会退出。</p></div>
      </div>
      <div className="stack">
        <Msg tone="warn" icon={TriangleAlert}>新 token 只显示一次。请先准备好保存它的地方，比如备忘录或收藏夹。</Msg>
        {failed && <Msg tone="bad">没有重置成功，旧 token 仍然有效。再试一次。</Msg>}
        <div className="actions">
          <button type="button" className="btn quiet" onClick={onClose}>取消</button>
          <button type="button" className="btn danger" disabled={busy} onClick={reset}>重置 token</button>
        </div>
      </div>
    </Dialog>
  )
  return (
    <Dialog onClose={onClose} labelledBy="rs2" locked={!saved}>
      <div className="head">
        <span className="ic ok"><KeyRound className="ico" aria-hidden /></span>
        <div><h2 id="rs2">这是你的新 token</h2><p>旧 token 已经失效。下次登录请用这一个。</p></div>
      </div>
      <div className="stack">
        <div className="token-box"><b>{token}</b><CopyButton text={token} /></div>
        <Msg tone="warn" icon={EyeOff}>关掉这个窗口后就<b>再也看不到</b>它了。平台不保存明文，也无法帮你查看。</Msg>
        <label className="agree"><input type="checkbox" checked={saved} onChange={e => setSaved(e.target.checked)} /><span>我已经把新 token 保存好了</span></label>
        <div className="actions"><button type="button" className="btn primary" disabled={!saved} onClick={onClose}>完成</button></div>
      </div>
    </Dialog>
  )
}
