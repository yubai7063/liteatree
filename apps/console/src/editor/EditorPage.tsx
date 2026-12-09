import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { CalendarClock, CircleAlert, ExternalLink, Globe, Images, LoaderCircle, MountainSnow, Music, Palette, Send, TreePine, Type } from 'lucide-react'
import { api, ApiError, getMeta, type Meta } from '../api'
import { cnDate, hostOf } from '../format'
import { CopyButton, Dialog, useToast } from '../ui/kit'
import { fieldLabel, type Tab } from './fields'
import { ScenePane, ThemePane, TreePane } from './LookPanes'
import { MusicPane } from './MusicPane'
import { PhotosPane } from './PhotosPane'
import { Preview } from './Preview'
import { SitePane } from './SitePane'
import { TextPane } from './TextPane'
import { useSite, type Site } from './useSite'
import './editor.css'

const TABS: { id: Tab; label: string; icon: typeof Palette }[] = [
  { id: 'theme', label: '主题', icon: Palette },
  { id: 'scene', label: '场景', icon: MountainSnow },
  { id: 'tree', label: '树与装饰', icon: TreePine },
  { id: 'text', label: '文字', icon: Type },
  { id: 'photos', label: '相册', icon: Images },
  { id: 'music', label: '音乐', icon: Music },
  { id: 'site', label: '站点', icon: Globe },
]

const today = () => new Date().toISOString().slice(0, 10)

export function EditorPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const tab = (TABS.some(t => t.id === params.get('tab')) ? params.get('tab') : 'theme') as Tab
  const setTab = (next: Tab) => setParams(next === 'theme' ? {} : { tab: next }, { replace: true })
  const [meta, setMeta] = useState<Meta | null>(null)
  const [publishing, setPublishing] = useState(false)
  const [blocked, setBlocked] = useState<string[] | null>(null)
  const [flagged, setFlagged] = useState<Set<string>>(new Set())
  const pane = useRef<HTMLDivElement>(null)

  const { site, setSite, draft, edit, flush, whenSaved, saveState, load, revision, unpublished } = useSite(
    () => toast.show('这份草稿在别的窗口改过了，已载入最新内容。', 'warn'),
    () => navigate('/login', { replace: true }),
  )

  useEffect(() => {
    getMeta().then(setMeta).catch(() => {})
  }, [])
  useEffect(() => {
    pane.current?.scrollTo(0, 0)
  }, [tab])

  if (!site || !draft) return <div className="boot" aria-busy="true" />

  const refreshStorage = () => api<Site>('/api/site').then(s => setSite(cur => (cur ? { ...cur, storage: s.storage } : cur))).catch(() => {})
  const uploaded = (kind: 'photos' | 'audio') => (n: number) =>
    setSite(cur => cur && { ...cur, storage: { ...cur.storage, used: cur.storage.used + n, [kind]: cur.storage[kind] + n } })
  /** Frees the file once the draft no longer uses it, unless the published page still does. */
  const removed = (assetId: string) => {
    const live = site.published
    if (live && [...live.gallery.photos, ...live.audio.tracks].some(x => x.assetId === assetId)) return
    whenSaved(() => api(`/api/media/${encodeURIComponent(assetId)}`, { method: 'DELETE' }).then(refreshStorage).catch(() => {}))
  }

  async function publish() {
    setPublishing(true)
    try {
      await flush()
      const { publishedAt } = await api<{ publishedAt: string }>('/api/site/publish', { method: 'POST', json: { revision: revision.current } })
      setSite(cur => cur && { ...cur, published: draft, publishedAt })
      setFlagged(new Set())
      toast.show(<>已发布。<a href={site!.url} target="_blank" rel="noreferrer">打开页面看看</a></>)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'sensitive_words') {
        const fields: string[] = err.extra.fields ?? []
        setFlagged(new Set(fields))
        setBlocked(fields)
      } else if (err instanceof ApiError && err.code === 'draft_conflict') {
        await load()
        toast.show('这份草稿在别的窗口改过了，已载入最新内容，请检查后再发布。', 'warn')
      } else toast.show('没有发布成功，检查网络后再试。', 'bad')
    } finally {
      setPublishing(false)
    }
  }

  const draftNote = !site.published
    ? { text: '还没有发布', short: '未发布' }
    : unpublished
      ? { text: `有 ${unpublished} 处修改未发布`, short: `${unpublished} 处未发布` }
      : null
  const showNotice = meta?.shutdownAt && meta.noticeFrom && today() >= meta.noticeFrom
  const landing = `//${meta?.domain ?? location.hostname.replace(/^admin\./, '')}${location.port ? ':' + location.port : ''}/`
  const paneProps = { config: draft, edit }

  return (
    <div className="editor">
      <header className="top">
        <a className="wm" href={landing} title="点亮一棵树首页"><span className="ring"><TreePine className="ico s" aria-hidden /></span><span>点亮一棵树</span></a>
        <div className="addr">
          <b>{site.subdomain}<span>.{hostOf(site.url).slice(site.subdomain.length + 1)}</span></b>
          <CopyButton text={site.url} label="" className="btn sm quiet icon" />
        </div>
        {draftNote && <div className="draft" title={draftNote.text}><i /><span className="long">{draftNote.text}</span><span className="short">{draftNote.short}</span></div>}
        <SaveStatus state={saveState} onRetry={() => flush().catch(() => toast.show('还是没保存上，检查一下网络。', 'bad'))} />
        <div className="grow" />
        <a className="btn sm hide-m" href={site.url} target="_blank" rel="noreferrer"><ExternalLink className="ico s" aria-hidden />打开我的页面</a>
        <button type="button" className="btn primary sm" onClick={publish} disabled={publishing || (!!site.published && !unpublished && saveState === 'saved')}>
          {publishing ? <LoaderCircle className="ico s spin" aria-hidden /> : <Send className="ico s" aria-hidden />}发布
        </button>
      </header>

      {site.status === 'taken_down' && (
        <div className="notice bad" role="alert"><CircleAlert className="ico" aria-hidden />
          <p>你的页面已被下线，访客暂时打不开。如果有疑问，请联系卖家并提供订单号。</p></div>
      )}
      {showNotice && (
        <div className="notice" role="status"><CalendarClock className="ico" aria-hidden />
          <p>本服务将于 <b>{cnDate(meta!.shutdownAt)}</b>关闭，关闭后所有数据会被永久删除。</p></div>
      )}

      <div className="main">
        <Preview config={draft} onInvalid={() => toast.show('预览没能显示这份设置，已保留上一版画面。', 'warn')} />
        <aside className="panel">
          <SheetHandle />
          <nav className="tabs" role="tablist" aria-label="设置分组">
            {TABS.map(t => (
              <button key={t.id} type="button" role="tab" id={'tab-' + t.id} aria-selected={tab === t.id} aria-controls="pane" onClick={() => setTab(t.id)}>
                <t.icon className="ico l" aria-hidden />{t.label}
              </button>
            ))}
          </nav>
          <div className="pane" id="pane" role="tabpanel" aria-labelledby={'tab-' + tab} ref={pane}>
            {tab === 'theme' && <ThemePane {...paneProps} />}
            {tab === 'scene' && <ScenePane {...paneProps} />}
            {tab === 'tree' && <TreePane {...paneProps} />}
            {tab === 'text' && <TextPane {...paneProps} flagged={flagged} />}
            {tab === 'photos' && <PhotosPane {...paneProps} flagged={flagged} onUploaded={uploaded('photos')} onRemoved={removed} />}
            {tab === 'music' && <MusicPane {...paneProps} flagged={flagged} onUploaded={uploaded('audio')} onRemoved={removed} />}
            {tab === 'site' && <SitePane site={site} toast={toast.show}
              onPassword={hasPassword => setSite(cur => cur && { ...cur, hasPassword })} />}
          </div>
        </aside>
      </div>

      {blocked && (
        <Dialog onClose={() => setBlocked(null)} labelledBy="blocked">
          <div className="head">
            <span className="ic warn"><CircleAlert className="ico" aria-hidden /></span>
            <div><h2 id="blocked">有文字不能发布</h2><p>下面这些地方包含不允许出现的词，改一改再发布。草稿已经保存，不会丢。</p></div>
          </div>
          <ul className="blocked">
            {blocked.map(path => {
              const f = fieldLabel(path)
              return <li key={path}><span>{f.label}</span>
                <button type="button" className="btn sm" onClick={() => { setTab(f.tab); setBlocked(null) }}>去修改</button></li>
            })}
          </ul>
          <div className="actions"><button type="button" className="btn quiet" onClick={() => setBlocked(null)}>知道了</button></div>
        </Dialog>
      )}
      {toast.view}
    </div>
  )
}

function SaveStatus({ state, onRetry }: { state: string; onRetry: () => void }) {
  if (state === 'error') return <button type="button" className="save bad" onClick={onRetry}>保存失败 · 重试</button>
  return <span className="save" aria-live="polite">{state === 'saved' ? '草稿已保存' : '保存中…'}</span>
}

/** Phone layout: drag the handle to give the preview more or less room (ARCHITECTURE §10.2). */
function SheetHandle() {
  const start = useRef<{ y: number; h: number } | null>(null)
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    const main = e.currentTarget.closest('.main') as HTMLElement
    const stage = main.querySelector('.stage') as HTMLElement
    start.current = { y: e.clientY, h: stage.getBoundingClientRect().height }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!start.current) return
    const main = e.currentTarget.closest('.main') as HTMLElement
    const h = Math.min(window.innerHeight * 0.7, Math.max(window.innerHeight * 0.14, start.current.h + e.clientY - start.current.y))
    main.style.setProperty('--stage-h', `${Math.round(h)}px`)
  }
  const up = () => { start.current = null }
  return <div className="handle" aria-hidden="true" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
}
