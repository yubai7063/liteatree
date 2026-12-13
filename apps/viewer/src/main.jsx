import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Aperture, CircleHelp, Hand, Images, Mouse, Music2, Pause, Sparkles, TreePine, X } from 'lucide-react'
import { safeResolveConfig } from '@tree/config'
import { useSound } from './sound'
import { HandController } from './hand'
import { Intro } from './intro'
import { Title } from './title'
import { countdown, elapsed } from './countdown'
import { PhotoViewer } from './photo-viewer'
import './styles.css'

// The server injects the published config as window.__TREE__ (ARCHITECTURE §3.2).
// In dev, ?fixture=name loads fixtures/{name}.json instead.
async function loadConfig() {
  if(window.__TREE__)return window.__TREE__
  if(import.meta.env.DEV) {
    const name=params.get('fixture')||'default'
    const response=await fetch('/fixtures/'+encodeURIComponent(name)+'.json')
    if(response.ok)return response.json()
  }
  return {}
}

const params=new URLSearchParams(location.search)
// Preview mode: embedded in the console iframe (same origin), config arrives by postMessage.
const preview=params.has('preview')
// The renderer's lite path (fewer particles and flakes, no bloom). Low-end devices take it on their own; the site
// owner can turn it on for every visitor (effects.lite, App below). ?lite forces it, ?full disables it.
const lowEnd=(navigator.hardwareConcurrency>0 && navigator.hardwareConcurrency<=4) || (navigator.deviceMemory>0 && navigator.deviceMemory<=2)
const emptyHand={x:.5,y:.5,present:false,gesture:'idle'}
const mediaUrl=(assetId,size)=>'/media/'+encodeURIComponent(assetId)+'/'+size
const trackUrl=track=>track.assetId==='default'
  ? import.meta.env.BASE_URL+'audio/silent-night-music-box.mp3'
  : mediaUrl(track.assetId,'audio')
let sceneModule
const loadScene=()=>sceneModule??=import('@tree/renderer')

const pad=value=>String(value).padStart(2,'0')
// 纪念日 (text.countdown): counts down to the target, or up from it in 'elapsed' mode, ticking every second.
function Countdown({ settings }) {
  const [now,setNow]=useState(()=>new Date())
  useEffect(()=>{
    const timer=setInterval(()=>setNow(new Date()),1000)
    return ()=>clearInterval(timer)
  },[])
  if(settings.mode==='elapsed'&&settings.target!=='christmas')return <Elapsed now={now} settings={settings}/>
  const {festive,values}=countdown(now,settings.target)
  const label=festive&&settings.target==='christmas'?'今天是圣诞节':settings.label
  return <div className="countdown" aria-label={label}>
    <div className="countdown-label"><span/>{label}<span/></div>
    <Clock values={values}/>
  </div>
}

function Clock({values,days=pad}) {
  return <div className="countdown-digits">
    {values.map((value,index)=><div className="countdown-unit" key={index}>
      <strong>{index?pad(value):days(value)}</strong><span>{['天','时','分','秒'][index]}</span>
    </div>)}
  </div>
}

// "我们已经在一起 520 天啦": the label as the caption, the number with its unit and the suffix below.
function Elapsed({now,settings:{label,suffix,units,target}}) {
  const time=elapsed(now,target)
  const parts=units==='years'?[...(time.years?[[time.years,'年']]:[]),[time.yearDays,'天']]:[[time.days,'天']]
  const spoken=label+(units==='clock'?time.clock.map((v,i)=>v+['天','时','分','秒'][i]).join(''):parts.map(([v,u])=>v+u).join(''))+suffix
  return <div className="countdown is-elapsed" aria-label={spoken} role="timer">
    {label&&<div className="countdown-label"><span/>{label}<span/></div>}
    {units==='clock'
      ? <Clock values={time.clock} days={String}/>
      : <div className="elapsed-line" aria-hidden="true">
        {parts.map(([value,unit])=><span className="elapsed-part" key={unit}><strong>{value}</strong><span>{unit}</span></span>)}
        {suffix&&<span className="elapsed-suffix">{suffix}</span>}
      </div>}
  </div>
}

const titles={gallery:'回忆相册',help:'操作指南'}
function Panel({kind,close,children}) {
  const ref=useRef(null)
  const id=useId()
  useEffect(()=>{
    const dialog=ref.current
    if(!dialog.open)dialog.showModal()
    return ()=>{if(dialog.open)dialog.close()}
  },[])
  return <dialog className="panel" ref={ref} aria-labelledby={id}
    onCancel={event=>{event.preventDefault();close()}}
    onClick={event=>{if(event.target===event.currentTarget)close()}}>
    <div className="panel-inner">
      <header className="panel-heading">
        <h2 id={id}>{titles[kind]}</h2>
        <button type="button" className="icon-button" aria-label="关闭面板" onClick={close}><X size={19}/></button>
      </header>
      <div className="panel-content">{children}</div>
    </div>
  </dialog>
}

function Gallery({photos,open}) {
  if(!photos.length)return <p className="gallery-empty">相册里还没有照片。</p>
  return <div className="gallery-panel">
    <div className="gallery-grid">
      {photos.map((photo,index)=><figure className="gallery-tile" key={photo.assetId}>
        <button type="button" aria-label={'查看'+(photo.caption?'：'+photo.caption:'照片 '+(index+1))} onClick={()=>open(index)}>
          <img src={mediaUrl(photo.assetId,'thumb')} alt="" loading="lazy"/>
        </button>
      </figure>)}
    </div>
  </div>
}

function Help() {
  return <div className="help-list">
    <p><Mouse size={19}/><span><strong>旋转和缩放</strong>拖动画面旋转，滚轮或双指缩放。</span></p>
    <p><Sparkles size={19}/><span><strong>星光绽放</strong>按住画面让星光散开，松手后回到树上。</span></p>
    <p><Images size={19}/><span><strong>查看照片</strong>悬停或轻点相框可翻转拉近，点击相框（手机上再点一次）可全屏查看。用拇指和食指捏合可抓住照片，分开手指可放回。</span></p>
    <p><Hand size={19}/><span><strong>手势控制</strong>开启摄像头后，用食指移动光标，张开手掌或捏合绽放星光，张开手掌左右移动可旋转光粒子。</span></p>
  </div>
}

// The free band between the heading copy (with the countdown) and the bottom dock, in
// pixels relative to the 3D canvas; the renderer centres an enlarged photo in it on portrait phones.
function sceneLayout() {
  const world=document.querySelector('.world'), hero=document.querySelector('.hero-copy'), dock=document.querySelector('.dock')
  if(!world||!hero||!dock)return null
  const base=world.getBoundingClientRect().top
  return {top:hero.getBoundingClientRect().bottom-base,bottom:dock.getBoundingClientRect().top-base,elements:[hero,dock]}
}

function App({ config }) {
  const { text, audio:{tracks} }=config
  const lite=params.has('lite') || (!params.has('full') && (lowEnd || config.effects.lite))
  const [intro,setIntro]=useState(!preview)
  const [revealing,setRevealing]=useState(preview)
  const [panel,setPanel]=useState(null)
  const [mode,setMode]=useState('tree')
  const [tracking,setTracking]=useState(false)
  const [cameraStatus,setCameraStatus]=useState('off')
  const [status,setStatus]=useState('idle')
  const [error,setError]=useState(false)
  const [trackIndex,setTrackIndex]=useState(0)
  const [photoIndex,setPhotoIndex]=useState(null)
  const view=useRef(null), world=useRef(null), hand=useRef(emptyHand), level=useRef(0)
  // The scene module loads asynchronously; a config that arrives meanwhile (preview postMessage) must not be lost.
  const latestConfig=useRef(config)
  latestConfig.current=config
  const sound=useSound(level,config.audio.autoplay)
  const track=tracks[trackIndex]
  const photos=config.gallery.photos
  // The renderer reports an assetId; the console preview never opens the full-screen view.
  const openPhoto=useRef(null)
  openPhoto.current=assetId=>{
    if(preview)return
    const index=latestConfig.current.gallery.photos.findIndex(photo=>photo.assetId===assetId)
    if(index>=0)setPhotoIndex(index)
  }

  useEffect(()=>{ document.title=text.pageTitle },[text.pageTitle])
  useEffect(()=>{loadScene().catch(()=>{})},[])
  useEffect(()=>{
    if(!revealing)return
    let cancelled=false
    loadScene().then(({createWorld})=>{
      if(cancelled)return
      world.current=createWorld(view.current,latestConfig.current,{mode:preview?'preview':'view',lite,hand,audio:level,onStatus:setStatus,onOpenPhoto:id=>openPhoto.current(id),resolveAsset:mediaUrl,layout:sceneLayout})
      world.current.setMode(mode)
    }).catch(error=>{
      if(cancelled)return
      console.error(error)
      setError(true)
    })
    return ()=>{cancelled=true;world.current?.dispose();world.current=null}
  },[revealing, lite])
  useEffect(()=>{world.current?.apply(config)},[config])
  useEffect(()=>{world.current?.setMode(mode)},[mode])

  function toggleHand() {
    setCameraStatus(tracking?'off':'loading')
    setTracking(!tracking)
  }
  const gestureLabel={idle:'静待星光',burst:'绽放',hover:'悬停'}[status]
  const wish=text.name?<><strong>{text.name}</strong>，{text.message}</>:text.message
  return <div className="app" data-lite={lite} onPointerDownCapture={event=>{
    if(!event.target.closest('[data-sound-toggle]'))sound.unlock()
  }}>
    <audio ref={sound.element} src={track&&!preview?trackUrl(track):undefined} preload="auto" loop={tracks.length===1}
      onEnded={()=>setTrackIndex(index=>(index+1)%tracks.length)}/>
    <div className="world" ref={view}/>
    {revealing&&<>
      <div className="scene-shade" aria-hidden="true"/>
      <header className="topbar">
        <span/>
        <div className="header-actions">
          <div className="status" data-active={status!=='idle'} aria-live="polite">
            <span className="status-dot"/><span>{mode==='tree'?'圣诞树':'星光漂浮'}</span><i/><span>{gestureLabel}</span>{lite&&<small>LITE</small>}
          </div>
          {track&&<button type="button" className="icon-button music-toggle" data-sound-toggle aria-label={sound.playing?'暂停音乐':'播放音乐'}
            title={sound.playing?'暂停音乐':'播放音乐'} onClick={sound.toggle} aria-pressed={sound.playing}>
            {sound.playing?<Pause size={17}/>:<Music2 size={19}/>}
          </button>}
        </div>
      </header>
      <main className="hero">
        <div className="hero-copy">
          <h1><Title text={text.pageTitle}/></h1>
          <p className={'hero-wish'+(text.name?' is-personal':'')}>{wish}</p>
          {text.countdown.enabled&&<div className="hero-actions"><Countdown settings={text.countdown}/></div>}
        </div>
      </main>
      <nav className="dock" aria-label="场景工具">
        <button onClick={()=>setMode(mode==='tree'?'float':'tree')} aria-pressed={mode==='float'}>
          {mode==='tree'?<Sparkles size={20}/>:<TreePine size={20}/>}<span>{mode==='tree'?'星光漂浮':'圣诞树'}</span>
        </button>
        <button onClick={()=>setPanel('gallery')}><Images size={20}/><span>回忆相册</span></button>
        <button onClick={toggleHand} aria-pressed={tracking} data-camera={cameraStatus}>
          <Hand size={20}/><span>手势控制</span>
        </button>
      </nav>
      <footer className="footer">
        <div className="quick-hints">
          <span><Mouse size={15}/><span className="mouse-text">拖动旋转 · 滚轮缩放</span><span className="touch-text">拖动旋转 · 双指缩放</span></span>
          <i/>
          <span><Sparkles size={15}/>按住绽放</span>
        </div>
        <button className="help-button" onClick={()=>setPanel('help')}><CircleHelp size={17}/><span>操作指南</span></button>
      </footer>
      {tracking&&<HandController currentHand={hand} onStatus={setCameraStatus}/>}
      {error&&<div className="world-error" role="alert"><Aperture size={21}/> 当前设备无法打开 3D 场景。请检查浏览器的 WebGL 支持。<a href="?lite">试用轻量模式</a></div>}
      {photoIndex!==null&&photos[photoIndex]&&<PhotoViewer photos={photos} index={photoIndex} setIndex={setPhotoIndex}
        close={()=>setPhotoIndex(null)} mediaUrl={mediaUrl}/>}
      {panel&&<Panel key={panel} kind={panel} close={()=>setPanel(null)}>
        {panel==='gallery'&&<Gallery photos={photos} open={setPhotoIndex}/>}
        {panel==='help'&&<Help/>}
      </Panel>}
    </>}
    {intro&&<Intro title={text.pageTitle} name={text.name} message={text.message} enterText={text.introText}
      blocked={sound.blocked} onUnlock={sound.unlock} onReveal={()=>setRevealing(true)} onFinish={()=>setIntro(false)}/>}
  </div>
}

// Messages: parent → {type:'tree:config', config}; viewer → {type:'tree:ready'} and
// {type:'tree:invalid'} when a config fails validation (defaults are kept then).
function usePreviewMessages(setConfig) {
  useEffect(()=>{
    if(!preview || window.parent===window)return
    const receive=event=>{
      if(event.origin!==location.origin || event.source!==window.parent)return
      if(event.data?.type!=='tree:config')return
      const result=safeResolveConfig(event.data.config)
      if(result.ok)setConfig(result.config)
      else window.parent.postMessage({type:'tree:invalid'},location.origin)
    }
    window.addEventListener('message',receive)
    window.parent.postMessage({type:'tree:ready'},location.origin)
    return ()=>window.removeEventListener('message',receive)
  },[])
}

function Root() {
  const [config,setConfig]=useState(null)
  usePreviewMessages(setConfig)
  useEffect(()=>{
    loadConfig().then(raw=>{
      const result=safeResolveConfig(raw)
      if(!result.ok)console.warn('TreeConfig invalid, falling back to defaults')
      // In preview, a config from the console may already be here; keep it.
      setConfig(current=>preview&&current?current:result.config)
    })
  },[])
  return config?<App config={config}/>:null
}
createRoot(document.getElementById('root')).render(<Root/>)
