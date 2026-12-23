import { useEffect, useRef, useState } from 'react'
import { swipeAxis, swipeOffset, swipeStep, wrapIndex } from '@tree/renderer/swipe'
import { ChevronLeft, ChevronRight, LoaderCircle, X } from 'lucide-react'

// Full-screen photo view (design/mockups/photo-view.html). The thumb is shown at once
// (already cached by the 3D gallery); only the current photo's `large` is fetched.
export function PhotoViewer({ photos, index, setIndex, close, mediaUrl }) {
  const ref=useRef(null)
  const photo=photos[index]
  const [loaded,setLoaded]=useState({})
  const [drag,setDrag]=useState(null)
  const press=useRef(null)
  // Whether the last press moved, so the click that ends a drag does not close the view. True until a press starts
  // in here: the tap that opened the view may still send its click.
  const dragged=useRef(true)
  const count=photos.length

  useEffect(()=>{
    const dialog=ref.current
    if(!dialog.open)dialog.showModal()
    return ()=>{if(dialog.open)dialog.close()}
  },[])
  // Goes round at both ends.
  const go=step=>setIndex(wrapIndex(index,step,count))
  useEffect(()=>{
    const key=event=>{
      if(event.key==='ArrowLeft')go(-1)
      else if(event.key==='ArrowRight')go(1)
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  })

  // Swipe with a finger or drag with the mouse: sideways changes the photo, a finger pulling down closes.
  function start(event) {
    if(press.current){ // a second finger: not a swipe
      press.current=null
      dragged.current=true
      setDrag(null)
      return
    }
    if(event.button!==0 || !event.isPrimary || event.target.closest('button'))return
    press.current={id:event.pointerId,x:event.clientX,y:event.clientY,axis:null}
  }
  function move(event) {
    const s=press.current
    if(!s || event.pointerId!==s.id)return
    const dx=event.clientX-s.x, dy=event.clientY-s.y
    if(!s.axis){
      s.axis=swipeAxis(dx,dy)
      if(!s.axis)return
      dragged.current=true
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    if(s.axis==='x')setDrag({x:swipeOffset(dx,count>1),y:0})
    else if(event.pointerType==='touch')setDrag({x:0,y:Math.max(0,dy)})
  }
  function end(event) {
    const s=press.current
    if(!s || event.pointerId!==s.id)return
    press.current=null
    setDrag(null)
    if(event.type==='pointercancel')return
    const dx=event.clientX-s.x, dy=event.clientY-s.y
    if(s.axis==='x'){
      const step=swipeStep(dx,dy)
      if(step)go(step)
    } else if(s.axis==='y' && event.pointerType==='touch' && dy>90)close()
  }
  // A new photo starts centred.
  useEffect(()=>setDrag(null),[index])

  if(!photo)return null
  const id=photo.assetId
  const ready=loaded[id]
  const style=drag?{transform:`translate(${drag.x}px,${drag.y}px)`,opacity:drag.y?Math.max(.4,1-drag.y/400):1,transition:'none'}:undefined
  return <dialog className="photo-view" ref={ref} aria-label="查看照片"
    onCancel={event=>{event.preventDefault();close()}}
    onPointerDownCapture={()=>{dragged.current=false}}
    onClick={event=>{if(!dragged.current && (event.target===event.currentTarget||event.target.classList.contains('pv-stage')))close()}}>
    <div className="pv-bar">
      <span className="pv-count" aria-live="polite"><b>{index+1}</b> / {count}</span>
      <button type="button" className="pv-round" aria-label="关闭" onClick={close}><X size={20}/></button>
    </div>
    <div className="pv-stage" onPointerDownCapture={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
      onDragStart={event=>event.preventDefault()}>
      <div className="pv-photo" style={style} key={id}>
        <img className="pv-thumb" src={mediaUrl(id,'thumb')} alt="" aria-hidden={ready?true:undefined} data-hidden={ready||undefined}/>
        <img className="pv-large" src={mediaUrl(id,'large')} alt={photo.caption||'照片 '+(index+1)} data-ready={ready||undefined}
          onLoad={()=>setLoaded(current=>({...current,[id]:true}))}/>
        {!ready&&<span className="pv-wait"><LoaderCircle size={14} className="pv-spin"/>正在加载原图</span>}
      </div>
      <button type="button" className="pv-round pv-nav pv-prev" aria-label="上一张" disabled={count<2} onClick={()=>go(-1)}><ChevronLeft size={20}/></button>
      <button type="button" className="pv-round pv-nav pv-next" aria-label="下一张" disabled={count<2} onClick={()=>go(1)}><ChevronRight size={20}/></button>
    </div>
    <div className="pv-cap">
      {photo.caption&&<><p>{photo.caption}</p><div className="pv-rule" aria-hidden="true">✦</div></>}
      <div className="pv-hint"><span className="mouse-text">拖动或 ← → 切换 · Esc 关闭</span><span className="touch-text">左右滑动切换 · 下滑关闭</span></div>
    </div>
  </dialog>
}
