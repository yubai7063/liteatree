import { useRef, useState, type DragEvent } from 'react'
import { ArrowUpToLine, ImagePlus, Trash2, Upload } from 'lucide-react'
import { LIMITS, type TreeConfig } from '@tree/config'
import { ApiError, upload } from '../api'
import { Dialog, Msg } from '../ui/kit'
import { ImageError, processPhoto } from './image'
import { SortableList, useSortableItem } from './Sortable'

type Photo = TreeConfig['gallery']['photos'][number]
type Edit = (update: (c: TreeConfig) => TreeConfig) => void

interface Job { id: number; name: string; progress: number | null }

const thumbUrl = (assetId: string) => `/media/${encodeURIComponent(assetId)}/thumb`

export function PhotosPane({ config, edit, onUploaded, onRemoved, flagged }: {
  config: TreeConfig; edit: Edit; flagged: Set<string>
  onUploaded: (bytes: number) => void
  onRemoved: (assetId: string) => void
}) {
  const photos = config.gallery.photos
  const input = useRef<HTMLInputElement>(null)
  const [jobs, setJobs] = useState<Job[]>([])
  const [problems, setProblems] = useState<string[]>([])
  const [open, setOpen] = useState<string | null>(null)
  const [over, setOver] = useState(false)
  const queue = useRef<Promise<void>>(Promise.resolve())
  const count = useRef(photos.length)
  count.current = photos.length + jobs.length

  const setPhotos = (update: (list: Photo[]) => Photo[]) =>
    edit(c => ({ ...c, gallery: { photos: update(c.gallery.photos) } }))

  function add(files: File[]) {
    const room = LIMITS.photos - count.current
    const picked = files.filter(f => f.type.startsWith('image/') || /\.(heic|heif|jpe?g|png|webp|gif)$/i.test(f.name))
    const accepted = picked.slice(0, Math.max(0, room))
    const notes: string[] = []
    if (picked.length < files.length) notes.push(`有 ${files.length - picked.length} 个文件不是图片，已跳过。`)
    if (accepted.length < picked.length) notes.push(`相册最多 ${LIMITS.photos} 张，多出的 ${picked.length - accepted.length} 张没有上传。`)
    setProblems(notes)
    const newJobs = accepted.map((f, i) => ({ id: Date.now() + i, name: f.name, progress: null }))
    setJobs(j => [...j, ...newJobs])
    // One at a time: decoding a 48MP photo takes a lot of memory on a phone.
    accepted.forEach((file, i) => {
      queue.current = queue.current.then(() => run(file, newJobs[i]!.id))
    })
  }

  async function run(file: File, id: number) {
    const progress = (p: number | null) => setJobs(js => js.map(j => (j.id === id ? { ...j, progress: p } : j)))
    try {
      const { thumb, large } = await processPhoto(file)
      const form = new FormData()
      form.set('thumb', thumb, 'thumb.jpg')
      form.set('large', large, 'large.jpg')
      progress(0)
      const res = await upload<{ assetId: string; bytes: number }>('/api/media/photo', form, progress)
      onUploaded(res.bytes)
      setPhotos(list => (list.length < LIMITS.photos ? [...list, { assetId: res.assetId, caption: '' }] : list))
    } catch (err) {
      const why = err instanceof ImageError
        ? '浏览器打不开这张照片，换成 JPG 再试'
        : err instanceof ApiError && err.code === 'quota_exceeded' ? '存储空间满了，先删掉一些照片或音乐'
        : err instanceof ApiError && err.code === 'file_too_large' ? '处理后仍然太大'
        : '上传失败，检查网络后再试'
      setProblems(p => [...p, `「${file.name}」${why}。`])
    } finally {
      setJobs(js => js.filter(j => j.id !== id))
    }
  }

  const drop = (e: DragEvent) => {
    e.preventDefault()
    setOver(false)
    add([...e.dataTransfer.files])
  }

  const current = open ? photos.findIndex(p => p.assetId === open) : -1
  const full = count.current >= LIMITS.photos

  return <>
    <h3>相册</h3>
    <p className="lede num">已上传 {photos.length} / {LIMITS.photos} 张 · 拖动调整顺序，点开可以加一句说明。</p>
    <section className="grp">
      <button type="button" className={'drop' + (over ? ' over' : '')} disabled={full} onClick={() => input.current?.click()}
        onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={drop}>
        <Upload className="ico l" aria-hidden />
        <b>{full ? '相册已满' : '添加照片'}</b>
        <span className="hint">JPG / PNG / WEBP / HEIC，上传前会自动压缩，并去掉位置信息</span>
      </button>
      <input ref={input} type="file" accept="image/*" multiple hidden
        onChange={e => { add([...(e.target.files ?? [])]); e.target.value = '' }} />
      {problems.map(p => <Msg tone="warn" key={p}>{p}</Msg>)}
      {photos.length === 0 && jobs.length === 0 && (
        <p className="empty"><ImagePlus className="ico" aria-hidden />还没有照片。没有照片时，树上会挂几张冬夜风景作为示意。</p>
      )}
      <SortableList items={photos} idOf={p => p.assetId} layout="grid" onReorder={next => setPhotos(() => next)}>
        <div className="photos">
          {photos.map((photo, i) => (
            <PhotoTile key={photo.assetId} photo={photo} index={i} flagged={flagged.has(`gallery.photos.${i}.caption`)}
              onOpen={() => setOpen(photo.assetId)} />
          ))}
          {jobs.map(job => (
            <div className="ph up" key={job.id} aria-label={`正在上传 ${job.name}`}>
              <span className="num">{job.progress === null ? '处理中…' : `上传中 ${Math.round(job.progress * 100)}%`}</span>
              <span className="meter"><i style={{ width: `${(job.progress ?? 0) * 100}%`, background: 'var(--gold)' }} /></span>
            </div>
          ))}
        </div>
      </SortableList>
    </section>

    {current >= 0 && (
      <PhotoSheet photo={photos[current]!} index={current} flagged={flagged.has(`gallery.photos.${current}.caption`)}
        onClose={() => setOpen(null)}
        onCaption={caption => setPhotos(list => list.map((p, i) => (i === current ? { ...p, caption } : p)))}
        onFirst={() => setPhotos(list => [list[current]!, ...list.filter((_, i) => i !== current)])}
        onDelete={() => {
          const id = photos[current]!.assetId
          setPhotos(list => list.filter((_, i) => i !== current))
          setOpen(null)
          onRemoved(id)
        }} />
    )}
  </>
}

function PhotoTile({ photo, index, flagged, onOpen }: { photo: Photo; index: number; flagged: boolean; onOpen: () => void }) {
  const s = useSortableItem(photo.assetId)
  return (
    <button type="button" ref={s.ref} style={s.style} className={'ph' + (s.dragging ? ' dragging' : '') + (flagged ? ' flagged' : '')}
      {...s.handle} onClick={onOpen} aria-label={`第 ${index + 1} 张${photo.caption ? '：' + photo.caption : ''}，点开编辑`}>
      <img src={thumbUrl(photo.assetId)} alt="" loading="lazy" draggable={false} />
      <span className="n num">{index + 1}</span>
      {photo.caption && <span className="cap">{photo.caption}</span>}
    </button>
  )
}

function PhotoSheet({ photo, index, flagged, onClose, onCaption, onFirst, onDelete }: {
  photo: Photo; index: number; flagged: boolean; onClose: () => void
  onCaption: (v: string) => void; onFirst: () => void; onDelete: () => void
}) {
  const [confirm, setConfirm] = useState(false)
  return (
    <Dialog onClose={onClose} labelledBy="photo-title" className="photo-sheet">
      <h2 id="photo-title">第 {index + 1} 张照片</h2>
      <img className="preview" src={thumbUrl(photo.assetId)} alt={photo.caption || '照片'} />
      <div className="field">
        <label htmlFor="cap">说明</label>
        <input id="cap" className={'input' + (flagged ? ' is-bad' : '')} maxLength={60} value={photo.caption}
          placeholder="比如：第一次一起看极光" onChange={e => onCaption(e.target.value)} />
        <span className="hint">访客点开照片时会看到这句话。</span>
      </div>
      {confirm ? (
        <div className="confirm">
          <span>删除后无法恢复。确定吗？</span>
          <button type="button" className="btn sm quiet" onClick={() => setConfirm(false)}>不删了</button>
          <button type="button" className="btn sm danger" onClick={onDelete}>删除</button>
        </div>
      ) : (
        <div className="actions spread">
          <button type="button" className="btn sm danger" onClick={() => setConfirm(true)}><Trash2 className="ico s" aria-hidden />删除</button>
          {index > 0 && <button type="button" className="btn sm" onClick={onFirst}><ArrowUpToLine className="ico s" aria-hidden />移到最前</button>}
          <button type="button" className="btn primary" onClick={onClose}>完成</button>
        </div>
      )}
    </Dialog>
  )
}
