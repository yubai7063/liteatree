import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Ban, TriangleAlert } from 'lucide-react'
import { api, ApiError } from '../api'
import { Dialog } from '../ui/kit'

/** A list endpoint that answers { items, next } with an offset cursor. Refetches when `url` changes. */
export function usePaged<P extends { items: R[]; next: number | null }, R>(url: string, onUnauthorized: () => void) {
  const [first, setFirst] = useState<P | null>(null)
  const [items, setItems] = useState<R[]>([])
  const [next, setNext] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [version, setVersion] = useState(0)
  const seq = useRef(0)

  async function fetchPage(cursor: number, append: boolean) {
    const n = ++seq.current
    setLoading(true)
    try {
      const page = await api<P>(`${url}${url.includes('?') ? '&' : '?'}cursor=${cursor}`)
      if (n !== seq.current) return
      if (!append) setFirst(page)
      setItems(cur => (append ? [...cur, ...page.items] : page.items))
      setNext(page.next)
      setError(false)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return onUnauthorized()
      if (n === seq.current) setError(true)
    } finally {
      if (n === seq.current) setLoading(false)
    }
  }
  useEffect(() => { fetchPage(0, false) }, [url, version])

  return {
    first, items, loading, error, more: next !== null,
    loadMore: () => next !== null && fetchPage(next, true),
    reload: () => setVersion(v => v + 1),
  }
}

export function Confirm({ title, tone, confirm, onConfirm, onClose, children }: {
  title: string; tone: 'bad' | 'warn'; confirm: string; onConfirm: () => Promise<void> | void; onClose: () => void; children: ReactNode
}) {
  const [busy, setBusy] = useState(false)
  const Icon = tone === 'bad' ? Ban : TriangleAlert
  return (
    <Dialog onClose={onClose} labelledBy="confirm-title" locked={busy}>
      <div className="head">
        <span className={'ic ' + tone}><Icon className="ico" aria-hidden /></span>
        <div><h2 id="confirm-title">{title}</h2><p>{children}</p></div>
      </div>
      <div className="actions">
        <button type="button" className="btn quiet" onClick={onClose} disabled={busy}>取消</button>
        <button type="button" className={'btn ' + (tone === 'bad' ? 'danger' : 'primary')} disabled={busy}
          onClick={async () => { setBusy(true); try { await onConfirm() } finally { setBusy(false) } }}>{confirm}</button>
      </div>
    </Dialog>
  )
}
