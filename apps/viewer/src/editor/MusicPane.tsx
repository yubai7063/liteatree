import { useEffect, useRef, useState } from 'react'
import { ArrowUp, GripVertical, Music, Pause, Play, Plus, Trash2 } from 'lucide-react'
import { LIMITS, type TreeConfig } from '@tree/config'
import { ApiError, upload } from '../api'
import { BUILTIN_TRACKS, getBuiltinTrack, isBuiltinTrack, trackUrl, type BuiltinTrack } from '../audio'
import { bytes, duration } from '../format'
import { Msg, Switch } from '../ui/kit'
import { SortableList, useSortableItem } from './Sortable'

type Track = TreeConfig['audio']['tracks'][number]
type Edit = (update: (c: TreeConfig) => TreeConfig) => void

const MAX_BYTES = 30 * 1024 * 1024

export function MusicPane({ config, edit, onRemoved }: {
  config: TreeConfig; edit: Edit
  onRemoved: (assetId: string) => void
}) {
  const tracks = config.audio.tracks
  const input = useRef<HTMLInputElement>(null)
  const player = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  const [job, setJob] = useState<{ name: string; progress: number } | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const setTracks = (update: (list: Track[]) => Track[]) => edit(c => ({ ...c, audio: { ...c.audio, tracks: update(c.audio.tracks) } }))

  async function add(file: File) {
    setProblem(null)
    if (!/\.(mp3|m4a)$/i.test(file.name) && !['audio/mpeg', 'audio/mp4', 'audio/x-m4a', 'audio/mp3'].includes(file.type))
      return setProblem('只支持 mp3 和 m4a 格式的音乐。')
    if (file.size > MAX_BYTES) return setProblem(`「${file.name}」有 ${bytes(file.size)}，单首不能超过 30MB。`)
    const form = new FormData()
    form.set('file', file, file.name)
    setJob({ name: file.name, progress: 0 })
    try {
      const res = await upload<{ assetId: string; bytes: number }>('/api/media/audio', form, progress => setJob({ name: file.name, progress }))
      const title = file.name.replace(/\.[^.]+$/, '').slice(0, 60)
      setTracks(list => [...list, { assetId: res.assetId, title }].slice(0, LIMITS.tracks))
    } catch (err) {
      setProblem(err instanceof ApiError && err.code === 'file_too_large' ? '文件超过 30MB 上限。'
        : err instanceof ApiError && err.code === 'unsupported_type' ? `「${file.name}」不是能识别的 mp3 或 m4a 文件。`
        : '上传失败，检查网络后再试。')
    } finally {
      setJob(null)
    }
  }

  function toggle(t: Track) {
    const audio = player.current!
    if (playing === t.assetId) {
      audio.pause()
      return setPlaying(null)
    }
    audio.src = trackUrl(t)
    audio.play().then(() => setPlaying(t.assetId)).catch(() => setPlaying(null))
  }
  useEffect(() => () => player.current?.pause(), [])

  function useBuiltinAsFirst(item: BuiltinTrack) {
    setTracks(list => {
      const rest = list.filter(t => t.assetId !== item.assetId)
      return [{ assetId: item.assetId, title: item.title }, ...rest].slice(0, LIMITS.tracks)
    })
  }

  function addBuiltin(item: BuiltinTrack) {
    setTracks(list => {
      if (list.some(t => t.assetId === item.assetId)) return list
      return [...list, { assetId: item.assetId, title: item.title }].slice(0, LIMITS.tracks)
    })
  }

  return <>
    <h3>音乐</h3>
    <p className="lede num">最多 {LIMITS.tracks} 首，按顺序循环播放 · 单首不超过 30MB</p>
    <audio ref={player} onEnded={() => setPlaying(null)} preload="none" />
    <section className="grp">
      <div className="layer">
        <div className="row">
          <div className="t"><span>默认播放</span>
            <span className="hint">{config.audio.autoplay
              ? '访客打开页面就开始播放。手机和微信里会被拦下，访客第一次轻点页面时再响起。'
              : '进入页面时不播放，访客自己点音乐按钮。'}</span></div>
          <Switch label="默认播放" checked={config.audio.autoplay}
            onChange={autoplay => edit(c => ({ ...c, audio: { ...c.audio, autoplay } }))} />
        </div>
      </div>
    </section>
    <section className="grp">
      <SortableList items={tracks} idOf={t => t.assetId} layout="list" onReorder={next => setTracks(() => next)}>
        <div className="tracks">
          {tracks.map((t, i) => (
            <TrackRow key={t.assetId} track={t} playing={playing === t.assetId} flagged={false}
              onToggle={() => toggle(t)}
              onTitle={title => setTracks(list => list.map((x, k) => (k === i ? { ...x, title } : x)))}
              onDelete={() => {
                if (playing === t.assetId) player.current?.pause()
                setTracks(list => list.filter((_, k) => k !== i))
                if (!isBuiltinTrack(t.assetId)) onRemoved(t.assetId)
              }} />
          ))}
        </div>
      </SortableList>
      {tracks.length === 0 && <p className="empty"><Music className="ico" aria-hidden />没有音乐时，页面会安安静静的。</p>}
      {job && (
        <div className="track up">
          <span className="num">上传中 {Math.round(job.progress * 100)}%</span>
          <span className="meter"><i style={{ width: `${job.progress * 100}%`, background: 'var(--gold)' }} /></span>
        </div>
      )}
      {problem && <Msg tone="warn">{problem}</Msg>}
      <div className="row-actions">
        <button type="button" className="btn" disabled={tracks.length >= LIMITS.tracks || !!job} onClick={() => input.current?.click()}>
          <Plus className="ico s" aria-hidden />添加本地音乐
        </button>
      </div>
      <input ref={input} type="file" accept=".mp3,.m4a,audio/mpeg,audio/mp4" hidden
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) add(f) }} />
    </section>
    <section className="grp">
      <h4>内置曲库</h4>
      <div className="tracks">
        {BUILTIN_TRACKS.map(item => {
          const index = tracks.findIndex(t => t.assetId === item.assetId)
          const isFirst = index === 0
          const inList = index >= 0
          return (
            <div key={item.assetId} className={'track builtin' + (isFirst ? ' is-active' : '')}>
              <button type="button" className="pl" aria-label={playing === item.assetId ? '暂停试听' : `试听「${item.title}」`} onClick={() => toggle(item)}>
                {playing === item.assetId ? <Pause className="ico s" aria-hidden /> : <Play className="ico s" aria-hidden />}
              </button>
              <span className="meta">
                <span className="name">{item.title}</span>
                <small>{item.hint}</small>
              </span>
              {isFirst ? (
                <span className="badge idle">首曲</span>
              ) : (
                <div className="builtin-acts">
                  <button type="button" className="btn sm quiet" title="设为开场首曲" onClick={() => useBuiltinAsFirst(item)}>
                    <ArrowUp className="ico s" aria-hidden />首曲
                  </button>
                  {!inList && tracks.length < LIMITS.tracks && (
                    <button type="button" className="btn sm quiet" onClick={() => addBuiltin(item)}>
                      <Plus className="ico s" aria-hidden />加入
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </section>
  </>
}

function TrackRow({ track, playing, flagged, onToggle, onTitle, onDelete }: {
  track: Track; playing: boolean; flagged: boolean; onToggle: () => void; onTitle: (v: string) => void; onDelete: () => void
}) {
  const s = useSortableItem(track.assetId)
  const [info, setInfo] = useState<string | null>(null)
  const builtin = getBuiltinTrack(track.assetId)

  // Length and size for display: metadata only, and a HEAD request for the size.
  useEffect(() => {
    if (builtin) return
    let cancelled = false
    const url = trackUrl(track)
    const probe = new Audio()
    probe.preload = 'metadata'
    const size = fetch(url, { method: 'HEAD' }).then(r => Number(r.headers.get('content-length')) || 0).catch(() => 0)
    probe.onloadedmetadata = async () => {
      const n = await size
      if (!cancelled) setInfo([isFinite(probe.duration) ? duration(probe.duration) : null, n ? bytes(n) : null].filter(Boolean).join(' · '))
    }
    probe.src = url
    return () => { cancelled = true; probe.src = '' }
  }, [track.assetId])

  return (
    <div className={'track' + (s.dragging ? ' dragging' : '')} ref={s.ref} style={s.style}>
      <button type="button" className="grip" aria-label={`拖动调整「${track.title}」的顺序`} {...s.handle}><GripVertical className="ico s" aria-hidden /></button>
      <button type="button" className="pl" aria-label={playing ? '暂停' : '试听'} onClick={onToggle}>
        {playing ? <Pause className="ico s" aria-hidden /> : <Play className="ico s" aria-hidden />}
      </button>
      <span className="meta">
        <input className={'title' + (flagged ? ' is-bad' : '')} value={track.title} maxLength={60} aria-label="音乐名字"
          onChange={e => onTitle(e.target.value)} />
        <small className="num">{builtin ? builtin.hint : info ?? ' '}</small>
      </span>
      {builtin ? <span className="badge idle">内置</span> : <span />}
      <button type="button" className="btn sm quiet icon" aria-label={`删除「${track.title}」`} onClick={onDelete}><Trash2 className="ico s" aria-hidden /></button>
    </div>
  )
}
