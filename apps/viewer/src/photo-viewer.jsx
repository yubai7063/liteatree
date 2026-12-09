import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, LoaderCircle, X } from 'lucide-react'

// Full-screen photo view (design/mockups/photo-view.html). The thumb is shown at once
// (already cached by the 3D gallery); only the current photo's `large` is fetched.
export function PhotoViewer({ photos, index, setIndex, close, mediaUrl }) {
  const ref=useRef(null)
  const photo=photos[index]
  const [loaded,setLoaded]=useState({})
  const [drag,setDrag]=useState(null)
  const touch=useRef(null)
  const count=photos.length

  useEffect(()=>{
    const dialog=ref.current
    if(!dialog.open)dialog.showModal()
    return ()=>{if(dialog.open)dialog.close()}
  },[])
  const go=step=>{
    const next=index+step
    if(next>=0 && next<count)setIndex(next)
  }
  useEffect(()=>{
    const key=event=>{
      if(event.key==='ArrowLeft')go(-1)
      else if(event.key==='ArrowRight')go(1)
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  })

  function start(event) {
    const t=event.touches[0]
    touch.current=event.touches.length===1?{x:t.clientX,y:t.clientY,axis:null}:null
  }
  function move(event) {
    const s=touch.current
    if(!s)return
    const t=event.touches[0], dx=t.clientX-s.x, dy=t.clientY-s.y
    if(!s.axis && Math.hypot(dx,dy)>10)s.axis=Math.abs(dx)>Math.abs(dy)?'x':'y'
    if(s.axis==='x')setDrag({x:dx,y:0})
    else if(s.axis==='y' && dy>0)setDrag({x:0,y:dy})
  }
  function end() {
    const s=touch.current
    touch.current=null
    if(!s || !drag){setDrag(null);return}
    if(s.axis==='x' && Math.abs(drag.x)>60)go(drag.x<0?1:-1)
    else if(s.axis==='y' && drag.y>90){close();return}
    setDrag(null)
  }
  // A new photo starts centred.
  useEffect(()=>setDrag(null),[index])

  if(!photo)return null
  const id=photo.assetId
  const ready=loaded[id]
  const style=drag?{transform:`translate(${drag.x}px,${drag.y}px)`,opacity:drag.y?Math.max(.4,1-drag.y/400):1,transition:'none'}:undefined
  return <dialog className="photo-view" ref={ref} aria-label="查看照片"
    onCancel={event=>{event.preventDefault();close()}}
    onClick={event=>{if(event.target===event.currentTarget||event.target.classList.contains('pv-stage'))close()}}>
    <div className="pv-bar">
      <span className="pv-count" aria-live="polite"><b>{index+1}</b> / {count}</span>
      <button type="button" className="pv-round" aria-label="关闭" onClick={close}><X size={20}/></button>
    </div>
    <div className="pv-stage" onTouchStart={start} onTouchMove={move} onTouchEnd={end} onTouchCancel={end}>
      <div className="pv-photo" style={style} key={id}>
        <img className="pv-thumb" src={mediaUrl(id,'thumb')} alt="" aria-hidden={ready?true:undefined} data-hidden={ready||undefined}/>
        <img className="pv-large" src={mediaUrl(id,'large')} alt={photo.caption||'照片 '+(index+1)} data-ready={ready||undefined}
          onLoad={()=>setLoaded(current=>({...current,[id]:true}))}/>
        {!ready&&<span className="pv-wait"><LoaderCircle size={14} className="pv-spin"/>正在加载原图</span>}
      </div>
      <button type="button" className="pv-round pv-nav pv-prev" aria-label="上一张" disabled={index===0} onClick={()=>go(-1)}><ChevronLeft size={20}/></button>
      <button type="button" className="pv-round pv-nav pv-next" aria-label="下一张" disabled={index===count-1} onClick={()=>go(1)}><ChevronRight size={20}/></button>
    </div>
    <div className="pv-cap">
      {photo.caption&&<><p>{photo.caption}</p><div className="pv-rule" aria-hidden="true">✦</div></>}
      <div className="pv-hint"><span className="mouse-text">← → 切换 · Esc 关闭</span><span className="touch-text">左右滑动切换 · 下滑关闭</span></div>
    </div>
  </dialog>
}
