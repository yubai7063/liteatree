import { useState } from 'react'
import { Ban, Eye, Lock } from 'lucide-react'
import { api, ApiError } from '../api'
import { bytes, shortTime } from '../format'
import { Msg } from '../ui/kit'
import { Confirm, usePaged } from './shared'

interface SiteRow {
  id: string; userId: string; subdomain: string; url: string; status: 'live' | 'taken_down'; published: boolean
  publishedAt: string | null; hasPassword: boolean; photos: number; bytes: number; orderNo: string; userBanned: boolean
}

const FILTERS = [['', '全部'], ['live', '在线'], ['unpublished', '未发布'], ['taken_down', '已下线']] as const

function badge(s: SiteRow) {
  if (s.status === 'taken_down') return <span className="badge bad">{s.userBanned ? '已下线 · 用户已封禁' : '已下线'}</span>
  return s.published ? <span className="badge live">在线</span> : <span className="badge idle">未发布</span>
}

export function Sites({ q, toast, onUnauthorized }: { q: string; toast: (t: string, tone?: 'ok' | 'bad') => void; onUnauthorized: () => void }) {
  const [status, setStatus] = useState('')
  const list = usePaged<{ items: SiteRow[]; next: number | null }, SiteRow>(`/api/ops/sites?q=${encodeURIComponent(q)}&status=${status}`, onUnauthorized)
  const [ask, setAsk] = useState<{ kind: 'takedown' | 'restore' | 'ban'; row: SiteRow } | null>(null)

  async function act() {
    if (!ask) return
    const { kind, row } = ask
    const path = kind === 'ban' ? `/api/ops/users/${row.userId}/ban` : `/api/ops/sites/${row.id}/${kind}`
    try {
      await api(path, { method: 'POST' })
      toast({ takedown: `${row.subdomain} 已下线`, restore: `${row.subdomain} 已恢复`, ban: `已封禁 ${row.subdomain} 的用户` }[kind])
      list.reload()
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onUnauthorized()
      toast('操作失败，再试一次。', 'bad')
    } finally {
      setAsk(null)
    }
  }

  return (
    <div className="content">
      <section className="panel">
        <header><h2>{q ? `搜索「${q}」` : '站点'}</h2><span className="hint">命中敏感词的内容在发布时就会被拦下，记录见概览的最近动态。</span></header>
        <div className="filters" role="group" aria-label="按状态筛选">
          {FILTERS.map(([v, label]) => <button type="button" key={v} className="chip" aria-pressed={status === v} onClick={() => setStatus(v)}>{label}</button>)}
        </div>
        {list.error ? <div className="pad"><Msg tone="bad">加载失败，刷新一下试试。</Msg></div> : (
          <div className="table-wrap"><table className="stacked">
            <thead><tr><th>子域名</th><th>状态</th><th>访问</th><th>照片</th><th>用量</th><th>最后发布</th><th>订单号</th><th /></tr></thead>
            <tbody>
              {list.items.map(s => (
                <tr key={s.id}>
                  <td className="mono sub">{s.subdomain}</td>
                  <td>{badge(s)}</td>
                  <td>{s.hasPassword ? <Lock className="ico s" aria-label="有访问密码" /> : <span className="muted">公开</span>}</td>
                  <td className="num">{s.photos}</td>
                  <td className="num">{bytes(s.bytes)}</td>
                  <td className="muted">{shortTime(s.publishedAt)}</td>
                  <td className="mono">{s.orderNo}</td>
                  <td className="act">
                    {s.status === 'live' && s.published && <a className="btn sm" href={s.url} target="_blank" rel="noreferrer"><Eye className="ico s" aria-hidden />查看</a>}
                    {s.status === 'live'
                      ? <button type="button" className="btn sm quiet" onClick={() => setAsk({ kind: 'takedown', row: s })}>下线</button>
                      : <button type="button" className="btn sm" onClick={() => setAsk({ kind: 'restore', row: s })}>恢复</button>}
                    {!s.userBanned && <button type="button" className="btn sm danger" onClick={() => setAsk({ kind: 'ban', row: s })}><Ban className="ico s" aria-hidden />封禁</button>}
                  </td>
                </tr>
              ))}
              {!list.items.length && !list.loading && <tr><td colSpan={8} className="muted">没有符合条件的站点。</td></tr>}
            </tbody>
          </table></div>
        )}
        {list.more && <div className="pad more"><button type="button" className="btn sm" disabled={list.loading} onClick={list.loadMore}>加载更多</button></div>}
      </section>

      {ask?.kind === 'takedown' && (
        <Confirm title={`下线 ${ask.row.subdomain}？`} tone="bad" confirm="下线" onConfirm={act} onClose={() => setAsk(null)}>
          访客打开页面会看到「已下线」。用户仍然可以登录控制台，之后可以在这里恢复。
        </Confirm>
      )}
      {ask?.kind === 'restore' && (
        <Confirm title={`恢复 ${ask.row.subdomain}？`} tone="warn" confirm="恢复" onConfirm={act} onClose={() => setAsk(null)}>
          {ask.row.userBanned
            ? '页面重新上线，同时解除封禁。用户的 token 在封禁时已经失效，需要登录的话请到 Token 页补发。'
            : '页面重新上线，访客可以正常打开。'}
        </Confirm>
      )}
      {ask?.kind === 'ban' && (
        <Confirm title={`封禁 ${ask.row.subdomain} 的用户？`} tone="bad" confirm="封禁" onConfirm={act} onClose={() => setAsk(null)}>
          页面会下线，用户的所有登录和 token 立刻失效。只在页面内容违规时使用。
        </Confirm>
      )}
    </div>
  )
}
