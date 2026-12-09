import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Monitor, Smartphone } from 'lucide-react'
import type { TreeConfig } from '@tree/config'
import { Seg } from '../ui/kit'

// The preview iframe is the viewer build in preview mode, same-origin with the console (ARCHITECTURE §9):
// we send {type:'tree:config'}, it answers {type:'tree:ready'} once and {type:'tree:invalid'} on a bad config.

const PHONE = { w: 390, h: 844 }

export function Preview({ config, onInvalid }: { config: TreeConfig; onInvalid: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const ready = useRef(false)
  const latest = useRef(config)
  latest.current = config
  const [device, setDevice] = useState<'desktop' | 'phone'>('desktop')
  const [scale, setScale] = useState(1)

  const post = () => frame.current?.contentWindow?.postMessage({ type: 'tree:config', config: latest.current }, location.origin)

  useEffect(() => {
    const receive = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow) return
      if (e.data?.type === 'tree:ready') {
        ready.current = true
        post()
      } else if (e.data?.type === 'tree:invalid') onInvalid()
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [])

  useEffect(() => {
    if (ready.current) post()
  }, [config])

  // Phone mode: a 390×844 viewport scaled down to fit the stage.
  useLayoutEffect(() => {
    if (device !== 'phone' || !stage.current) return
    const fit = () => {
      const { clientWidth: w, clientHeight: h } = stage.current!
      setScale(Math.min(1, (h - 96) / PHONE.h, (w - 48) / PHONE.w))
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(stage.current)
    return () => observer.disconnect()
  }, [device])

  return (
    <div className={'stage ' + device} ref={stage} aria-label="实时预览">
      <div className="frame" style={device === 'phone' ? { width: PHONE.w, height: PHONE.h, transform: `scale(${scale})` } : undefined}>
        <iframe ref={frame} src="/_v/?preview" title="页面预览" />
      </div>
      <span className="stage-tag">预览 · 草稿</span>
      <div className="stage-bar">
        <Seg label="预览尺寸" value={device} onChange={setDevice}
          options={[{ value: 'desktop', label: '电脑', icon: Monitor }, { value: 'phone', label: '手机', icon: Smartphone }]} />
      </div>
    </div>
  )
}
