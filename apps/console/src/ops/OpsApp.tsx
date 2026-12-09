import { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import { Globe, LayoutDashboard, LogOut, Search, ShieldCheck, Ticket, TreePine } from 'lucide-react'
import { api } from '../api'
import { useToast } from '../ui/kit'
import { OpsLogin } from './OpsLogin'
import { Overview } from './Overview'
import { Sites } from './Sites'
import { Tokens } from './Tokens'
import './ops.css'

// ops.html (ARCHITECTURE §10.3). The 「系统」 page comes after launch; `pnpm ops:settings` stands in until then.

const NAV = [
  { path: '/ops', label: '概览', icon: LayoutDashboard },
  { path: '/ops/tokens', label: 'Token', icon: Ticket },
  { path: '/ops/sites', label: '站点', icon: Globe },
]

export default function OpsApp() {
  const [me, setMe] = useState<string | null | undefined>(undefined)
  useEffect(() => {
    api<{ username: string }>('/api/ops/me').then(r => setMe(r.username)).catch(() => setMe(null))
  }, [])
  useEffect(() => {
    document.title = '运营后台 · 点亮一棵树'
  }, [])

  if (me === undefined) return <div className="boot" aria-busy="true" />
  return (
    <Routes>
      <Route path="login" element={me ? <Navigate to="/ops" replace /> : <OpsLogin onDone={setMe} />} />
      <Route path="*" element={me ? <Shell username={me} onLogout={() => setMe(null)} /> : <Navigate to="/ops/login" replace />} />
    </Routes>
  )
}

function Shell({ username, onLogout }: { username: string; onLogout: () => void }) {
  const location = useLocation()
  const navigate = useNavigate()
  const toast = useToast()
  const q = new URLSearchParams(location.search).get('q') ?? ''
  const [search, setSearch] = useState(q)
  useEffect(() => setSearch(q), [q])
  const current = NAV.find(n => n.path === location.pathname) ?? NAV[0]!

  async function logout() {
    await api('/api/ops/logout', { method: 'POST' }).catch(() => {})
    onLogout()
    navigate('/ops/login', { replace: true })
  }
  // The search box filters tokens or sites; from the overview it searches tokens.
  function submit(e: React.FormEvent) {
    e.preventDefault()
    const target = current.path === '/ops/sites' ? '/ops/sites' : '/ops/tokens'
    navigate(search.trim() ? `${target}?q=${encodeURIComponent(search.trim())}` : target)
  }
  const unauthorized = () => { onLogout(); navigate('/ops/login', { replace: true }) }

  return (
    <div className="opsapp">
      <aside className="side">
        <div className="mark"><div className="ring"><TreePine className="ico s" aria-hidden /></div><span>点亮一棵树<small>运营后台</small></span></div>
        <nav aria-label="运营后台">
          {NAV.map(n => (
            <button key={n.path} type="button" aria-current={n.path === current.path ? 'page' : undefined} onClick={() => navigate(n.path)}>
              <n.icon className="ico" aria-hidden />{n.label}
            </button>
          ))}
        </nav>
        <div className="who">
          <ShieldCheck className="ico s" aria-hidden />{username} · 已通过 TOTP
          <button type="button" className="btn sm quiet icon" aria-label="退出" title="退出" onClick={logout}><LogOut className="ico s" aria-hidden /></button>
        </div>
      </aside>
      <div className="main">
        <header className="head">
          <h1>{current.label}</h1>
          <form className="search" role="search" onSubmit={submit}>
            <Search className="ico s" aria-hidden />
            <input className="input" placeholder={current.path === '/ops/sites' ? '搜索子域名或订单号' : '搜索订单号、子域名或 token 后 4 位'}
              aria-label="搜索" value={search} onChange={e => setSearch(e.target.value)} />
          </form>
          <button type="button" className="btn sm quiet icon mobile-out" aria-label="退出" onClick={logout}><LogOut className="ico s" aria-hidden /></button>
        </header>
        <Routes>
          <Route index element={<Overview onUnauthorized={unauthorized} />} />
          <Route path="tokens" element={<Tokens q={q} toast={toast.show} onUnauthorized={unauthorized} />} />
          <Route path="sites" element={<Sites q={q} toast={toast.show} onUnauthorized={unauthorized} />} />
          <Route path="*" element={<Navigate to="/ops" replace />} />
        </Routes>
      </div>
      {toast.view}
    </div>
  )
}
