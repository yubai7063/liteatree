import { useEffect, useState } from 'react'
import { api, ApiError } from '../api'
import { bytes, shortTime } from '../format'
import { Msg } from '../ui/kit'

interface OverviewData {
  tokens: { total: number; unused: number; active: number; revoked: number }
  activatedToday: number
  mediaBytes: number
  disk: { total: number; free: number } | null
  lastBackup: string | null
  activationOpen: boolean
  shutdownAt: string | null
  events: { at: string; kind: string; subdomain: string | null; orderNo: string | null }[]
}

export const EVENT_BADGE: Record<string, [string, string]> = {
  activate: ['激活', 'live'],
  publish: ['发布', 'info'],
  sensitive_block: ['敏感词拦截', 'warn'],
  reset_token: ['重置 token', 'idle'],
  reissue: ['补发 token', 'idle'],
  revoke: ['吊销 token', 'bad'],
  takedown: ['下线', 'bad'],
  restore: ['恢复', 'live'],
  ban: ['封禁', 'bad'],
  tokens_batch: ['生成 token', 'idle'],
}

const daysUntil = (iso: string) => Math.ceil((Date.parse(iso + 'T00:00:00+08:00') - Date.now()) / 86_400_000)

export function Overview({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [data, setData] = useState<OverviewData | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    api<OverviewData>('/api/ops/overview').then(setData).catch(err => {
      if (err instanceof ApiError && err.status === 401) onUnauthorized()
      else setFailed(true)
    })
  }, [])

  if (failed) return <div className="content"><Msg tone="bad">概览加载失败，刷新一下试试。</Msg></div>
  if (!data) return <div className="content" aria-busy="true" />
  const { tokens, disk } = data
  const pct = tokens.total ? Math.round((tokens.active / tokens.total) * 100) : 0
  return (
    <div className="content">
      <dl className="strip">
        <div><dt>已生成 token</dt><dd className="num">{tokens.total}</dd></div>
        <div><dt><span className="dot" style={{ background: 'var(--aurora)' }} />已激活</dt><dd className="num">{tokens.active}<small>{pct}%</small></dd></div>
        <div><dt><span className="dot" style={{ background: 'var(--mist)' }} />未使用</dt><dd className="num">{tokens.unused}</dd></div>
        <div><dt><span className="dot" style={{ background: 'var(--berry)' }} />已吊销 / 封禁</dt><dd className="num">{tokens.revoked}</dd></div>
      </dl>
      <div className="cols">
        <section className="panel">
          <header><h2>最近动态</h2><span className="hint num">今天新激活 {data.activatedToday} 个</span></header>
          {data.events.length ? (
            <div className="table-wrap"><table>
              <thead><tr><th>时间</th><th>事件</th><th>子域名</th><th>订单号</th></tr></thead>
              <tbody>
                {data.events.map((e, i) => {
                  const [label, tone] = EVENT_BADGE[e.kind] ?? [e.kind, 'idle']
                  return <tr key={i}>
                    <td className="muted">{shortTime(e.at)}</td>
                    <td><span className={'badge ' + tone}>{label}</span></td>
                    <td className="mono">{e.subdomain ?? '—'}</td>
                    <td className="mono">{e.orderNo ?? '—'}</td>
                  </tr>
                })}
              </tbody>
            </table></div>
          ) : <p className="pad hint">还没有动态。</p>}
        </section>
        <section className="panel">
          <header><h2>服务器</h2></header>
          <div className="pad kv">
            {disk ? <>
              <div className="row"><span>磁盘</span><span className="num">{bytes(disk.total - disk.free)} / {bytes(disk.total)}</span></div>
              <div className="meter"><i style={{ width: `${((disk.total - disk.free) / disk.total) * 100}%`, background: 'var(--gold)' }} /></div>
            </> : <div className="row"><span>磁盘</span><span>读取不到</span></div>}
            <div className="row"><span>媒体文件</span><span className="num">{bytes(data.mediaBytes)}</span></div>
            <div className="row"><span>最近备份</span><span>{data.lastBackup ? shortTime(data.lastBackup) : '尚未配置'}</span></div>
            <div className="row"><span>新激活</span>{data.activationOpen ? <span className="badge live">开放中</span> : <span className="badge warn">已关闭</span>}</div>
            <div className="row"><span>停服日期</span><span className="num">{data.shutdownAt ? `${data.shutdownAt} · 还有 ${daysUntil(data.shutdownAt)} 天` : '未设置'}</span></div>
          </div>
        </section>
      </div>
    </div>
  )
}
