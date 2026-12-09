import { useEffect, useState, type FormEvent } from 'react'
import { Download, KeyRound, LoaderCircle, TriangleAlert } from 'lucide-react'
import { api, ApiError } from '../api'
import { shortTime } from '../format'
import { CopyButton, Dialog, Msg } from '../ui/kit'
import { Confirm, usePaged } from './shared'

interface TokenRow {
  id: string; hint: string; batch: string | null; status: 'unused' | 'active' | 'revoked'; activatedAt: string | null
  replaced: boolean; orderNo: string | null; subdomain: string | null; userBanned: boolean; resets: number | null
}
interface TokenPage { items: TokenRow[]; next: number | null; counts: { all: number; unused: number; active: number; revoked: number } }

const STATUS: Record<TokenRow['status'], [string, string]> = { unused: ['未使用', 'idle'], active: ['已激活', 'live'], revoked: ['已吊销', 'bad'] }
const MAX = 5000

export function Tokens({ q, toast, onUnauthorized }: { q: string; toast: (t: string, tone?: 'ok' | 'bad') => void; onUnauthorized: () => void }) {
  const [status, setStatus] = useState('')
  const list = usePaged<TokenPage, TokenRow>(`/api/ops/tokens?q=${encodeURIComponent(q)}&status=${status}`, onUnauthorized)
  const [ask, setAsk] = useState<{ kind: 'reissue' | 'revoke'; row: TokenRow } | null>(null)
  const [issued, setIssued] = useState<{ token: string; row: TokenRow } | null>(null)
  const counts = list.first?.counts

  async function act() {
    if (!ask) return
    const { kind, row } = ask
    try {
      if (kind === 'reissue') {
        const { token } = await api<{ token: string }>(`/api/ops/tokens/${row.id}/reissue`, { method: 'POST' })
        setIssued({ token, row })
      } else {
        await api(`/api/ops/tokens/${row.id}/revoke`, { method: 'POST' })
        toast(`已吊销 ····${row.hint}`)
      }
      list.reload()
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onUnauthorized()
      toast(err instanceof ApiError && err.code === 'user_banned' ? '这个用户已被封禁，先恢复站点再补发。' : '操作失败，再试一次。', 'bad')
    } finally {
      setAsk(null)
    }
  }

  return (
    <div className="content">
      <Generate onDone={() => list.reload()} onUnauthorized={onUnauthorized} />
      <section className="panel">
        <header><h2>{q ? `搜索「${q}」` : '全部 token'}</h2>{counts && <span className="hint num">共 {counts.all} 个</span>}</header>
        <div className="filters" role="group" aria-label="按状态筛选">
          {[['', '全部', counts?.all], ['unused', '未使用', counts?.unused], ['active', '已激活', counts?.active], ['revoked', '已吊销', counts?.revoked]].map(([v, label, n]) => (
            <button type="button" key={v as string} className="chip" aria-pressed={status === v} onClick={() => setStatus(v as string)}>
              {label}{v && n !== undefined ? ` ${n}` : ''}
            </button>
          ))}
        </div>
        {list.error ? <div className="pad"><Msg tone="bad">加载失败，刷新一下试试。</Msg></div> : (
          <div className="table-wrap"><table className="stacked">
            <thead><tr><th>token</th><th>批次</th><th>状态</th><th>订单号</th><th>子域名</th><th>激活时间</th><th>重置</th><th /></tr></thead>
            <tbody>
              {list.items.map(r => (
                <tr key={r.id}>
                  <td className="mono">XMAS-····-····-····-{r.hint}</td>
                  <td>{r.batch ?? '—'}</td>
                  <td><span className={'badge ' + STATUS[r.status][1]}>{STATUS[r.status][0]}</span></td>
                  <td className={r.orderNo ? 'mono' : 'muted'}>{r.orderNo ?? '—'}</td>
                  <td className={r.subdomain ? 'mono sub' : 'muted'}>{r.subdomain ?? '—'}</td>
                  <td className="muted">{shortTime(r.activatedAt)}</td>
                  <td className="num">{r.resets ?? '—'}</td>
                  <td className="act">
                    {r.status === 'revoked'
                      ? <span className="muted">{r.replaced ? '被重置替换' : r.userBanned ? '用户已封禁' : '已吊销'}</span>
                      : <>
                        {r.status === 'active' && !r.userBanned && <button type="button" className="btn sm" onClick={() => setAsk({ kind: 'reissue', row: r })}>补发</button>}
                        <button type="button" className="btn sm quiet" onClick={() => setAsk({ kind: 'revoke', row: r })}>吊销</button>
                      </>}
                  </td>
                </tr>
              ))}
              {!list.items.length && !list.loading && <tr><td colSpan={8} className="muted">没有符合条件的 token。</td></tr>}
            </tbody>
          </table></div>
        )}
        {list.more && <div className="pad more"><button type="button" className="btn sm" disabled={list.loading} onClick={list.loadMore}>加载更多</button></div>}
      </section>

      {ask?.kind === 'reissue' && (
        <Confirm title="补发 token？" tone="warn" confirm="补发" onConfirm={act} onClose={() => setAsk(null)}>
          给 <b className="mono">{ask.row.subdomain}</b>（订单号 <b className="mono">{ask.row.orderNo}</b>）生成一个新 token。旧 token 立刻失效，用户在所有设备上的登录都会退出。补发前请先核对订单号。
        </Confirm>
      )}
      {ask?.kind === 'revoke' && (
        <Confirm title="吊销这个 token？" tone="bad" confirm="吊销" onConfirm={act} onClose={() => setAsk(null)}>
          {ask.row.status === 'unused'
            ? <>····{ask.row.hint} 还没有被激活，吊销后就不能再用来激活。</>
            : <>吊销后 <b className="mono">{ask.row.subdomain}</b> 的用户无法再登录，已发布的页面不受影响。需要时可以在这里补发新 token。</>}
        </Confirm>
      )}
      {issued && (
        <Dialog onClose={() => setIssued(null)} labelledBy="issued">
          <div className="head">
            <span className="ic ok"><KeyRound className="ico" aria-hidden /></span>
            <div><h2 id="issued">新 token</h2><p>发给 <b className="mono">{issued.row.subdomain}</b> 的用户。关掉后就看不到了。</p></div>
          </div>
          <div className="stack">
            <div className="token-box"><b>{issued.token}</b><CopyButton text={issued.token} /></div>
            <div className="actions"><button type="button" className="btn primary" onClick={() => setIssued(null)}>完成</button></div>
          </div>
        </Dialog>
      )}
    </div>
  )
}

function Generate({ onDone, onUnauthorized }: { onDone: () => void; onUnauthorized: () => void }) {
  const [count, setCount] = useState('50')
  const [batch, setBatch] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const n = Number(count)
  const valid = Number.isInteger(n) && n >= 1 && n <= MAX && batch.trim().length > 0

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/ops/tokens/batch', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ count: n, batch: batch.trim() }),
      })
      if (res.status === 401) return onUnauthorized()
      if (!res.ok) throw new Error()
      const name = res.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1] ?? 'tokens.csv'
      const url = URL.createObjectURL(await res.blob())
      const a = document.createElement('a')
      a.href = url
      a.download = name
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      onDone()
    } catch {
      setError('没有生成成功，再试一次。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel">
      <header><h2>批量生成</h2></header>
      <form className="pad gen-wrap" onSubmit={submit}>
        <div className="gen">
          <div className="field"><label htmlFor="n">数量</label>
            <input id="n" className="input num" inputMode="numeric" value={count} onChange={e => setCount(e.target.value.replace(/\D/g, '').slice(0, 4))} /></div>
          <div className="field"><label htmlFor="b">批次备注</label>
            <input id="b" className="input" maxLength={60} placeholder="比如：闲鱼 · 12 月第 2 批" value={batch} onChange={e => setBatch(e.target.value)} /></div>
          <button className="btn primary" disabled={!valid || busy}>
            {busy ? <LoaderCircle className="ico s spin" aria-hidden /> : <Download className="ico s" aria-hidden />}生成并下载 CSV
          </button>
        </div>
        {error && <Msg tone="bad">{error}</Msg>}
        <div className="callout"><TriangleAlert className="ico s" aria-hidden /><span>token 明文只会在这次下载的 CSV 里出现一次，服务器只保存哈希值。请把 CSV 保存好，再导入发卡平台。一次最多 {MAX} 个。</span></div>
      </form>
    </section>
  )
}
