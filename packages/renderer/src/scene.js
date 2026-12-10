import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { Pass } from 'three/addons/postprocessing/Pass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { makeSky } from './sky'
import { random } from './random'
import { burstCenterY, makeTree, startY } from './tree'
import { makeGallery } from './gallery'
import { placeholderPhotos } from './placeholders'

const idleHand={current:{x:.5,y:.5,present:false,gesture:'idle'}}
const silence={current:0}

// TreeConfig → the settings object tree.js understands. Lite mode keeps the
// upstream ?lite budget (1500 particles, 80 boxes / bells at default counts).
function treeSettings(config, lite) {
  const { tree, decor }=config
  return {
    particles:lite?Math.round(tree.particles/4):tree.particles,
    boxes:lite?Math.round(decor.boxes*80/220):decor.boxes,
    bells:lite?Math.round(decor.bells*80/220):decor.bells,
    primary:tree.primary, accent:tree.accent,
    primaryEnabled:tree.primaryEnabled, primaryShare:tree.primaryShare, primaryBrightness:tree.primaryBrightness,
    accentEnabled:tree.accentEnabled, accentShare:tree.accentShare, accentBrightness:tree.accentBrightness,
    garlandAccent:decor.garlandAccent.enabled, garlandAccentShare:decor.garlandAccent.share,
    box1:decor.boxColors[0], box2:decor.boxColors[1], bellColor:decor.bellColor,
    needles:tree.needles, topper:tree.topper, garland:decor.garland,
    rotate:tree.rotate.enabled, rotateSpeed:tree.rotate.speed,
  }
}
// Snow 0..0.5 is the version 1 range (up to 2000 flakes); above that it climbs to 16000 with flakes up to 40%
// larger, so a blizzard reads as one. Device tiers cap the count:
// lite keeps the upstream ratio (570 per 2000) up to 2500, touch devices stop at 6000.
const touch=typeof matchMedia==='function' && matchMedia('(pointer: coarse)').matches
function snowCount(config,lite) {
  const s=config.weather.snow
  const full=s<=.5 ? s*4000 : T.MathUtils.lerp(2000,16000,(s-.5)/.5)
  return Math.round(lite ? Math.min(2500,full*570/2000) : touch ? Math.min(6000,full) : full)
}

const TAU=Math.PI*2
const fit=(a,b,speed,dt)=>T.MathUtils.damp(a,b,speed,dt)

class WorldPass extends Pass {
  constructor(sky, scene, camera) {
    super()
    this.sky=sky
    this.scene=scene
    this.camera=camera
    this.needsSwap=false
  }
  render(renderer, writeBuffer, readBuffer) {
    renderer.setRenderTarget(this.renderToScreen?null:readBuffer)
    renderer.clear()
    renderer.render(this.sky.scene,this.sky.camera)
    renderer.clearDepth()
    renderer.render(this.scene,this.camera)
  }
}

function ground() {
  const group=new T.Group()
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=256
  const ctx=canvas.getContext('2d')
  const gradient=ctx.createRadialGradient(128,128,10,128,128,128)
  gradient.addColorStop(0,'rgba(255,172,85,.49)')
  gradient.addColorStop(.22,'rgba(219,140,75,.36)')
  gradient.addColorStop(.49,'rgba(144,103,78,.28)')
  gradient.addColorStop(.73,'rgba(114,103,92,.1)')
  gradient.addColorStop(1,'rgba(20,20,20,0)')
  ctx.fillStyle=gradient
  ctx.fillRect(0,0,256,256)
  const rng=random(1818)
  for(let i=0;i<4300;i++){
    const a=rng()*TAU,r=Math.sqrt(rng())*124,s=.2+rng()*1.75
    ctx.fillStyle=i%5?'rgba(255,224,163,'+((1-r/124)*.29)+')':'rgba(10,25,46,'+((1-r/124)*.24)+')'
    ctx.fillRect(128+Math.cos(a)*r,128+Math.sin(a)*r,s,s*.83)
  }
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const glow=new T.Mesh(new T.PlaneGeometry(26,22),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false}))
  glow.rotation.x=-Math.PI/2
  glow.position.y=startY-.42
  glow.renderOrder=-4
  group.add(glow)
  const ringMaterial=new T.MeshBasicMaterial({color:'#ebb278',transparent:true,opacity:.22,depthWrite:false,toneMapped:false,side:T.DoubleSide})
  const ring=new T.Mesh(new T.RingGeometry(6.51,6.55,128),ringMaterial)
  ring.rotation.x=-Math.PI/2
  ring.position.y=startY-.405
  ring.renderOrder=-3
  group.add(ring)
  return { group,ringMaterial }
}

const snowVertex=`
  uniform float time; uniform float pixels;
  attribute float seed; attribute float size;
  varying float vAlpha;
  void main(){
    vec3 p=position;
    p.y=mod(p.y-time*(.36+seed*.77)+32.,28.)-10.;
    p.x+=sin(time*.5+seed*37.+p.y*.32)*(.38+seed*.5);
    p.z+=cos(time*.39+seed*41.)*.53;
    vec4 mv=modelViewMatrix*vec4(p,1.);
    vAlpha=smoothstep(3.,11.,-mv.z)*(.24+seed*.61)*smoothstep(-9.5,-6.,p.y);
    gl_PointSize=clamp(size*pixels*38./max(2.,-mv.z),1.,12.);
    gl_Position=projectionMatrix*mv;
  }
`
const snowFragment=`
  varying float vAlpha;
  void main(){
    float r=length(gl_PointCoord-.5);
    float a=(1.-smoothstep(.07,.48,r))*vAlpha;
    if(a<.018)discard;
    gl_FragColor=vec4(.63,.81,1.,a);
    #include <colorspace_fragment>
  }
`

const snowScale=(config)=>1+.4*Math.max(0,(config.weather.snow-.5)/.5)
function snowfall(count,scale=1) {
  const rng=random(4817), points=[], sizes=[], seeds=[]
  for(let i=0;i<count;i++){
    const angle=rng()*TAU,r=Math.sqrt(rng())*30
    points.push(Math.cos(angle)*r,rng()*28,Math.sin(angle)*r)
    sizes.push((.85+Math.pow(rng(),4)*4.3)*scale)
    seeds.push(rng())
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('seed',new T.Float32BufferAttribute(seeds,1))
  geo.setAttribute('size',new T.Float32BufferAttribute(sizes,1))
  const snow=new T.Points(geo,new T.ShaderMaterial({ uniforms:{time:{value:0},pixels:{value:1}},
    vertexShader:snowVertex,fragmentShader:snowFragment,transparent:true,depthWrite:false,toneMapped:false }))
  snow.frustumCulled=false
  return snow
}

/**
 * Render a tree from a resolved TreeConfig (see @tree/config).
 * options: { mode: 'view'|'preview', lite, resolveAsset(assetId,'thumb'|'large'), hand, audio, onStatus, onOpenPhoto(assetId) }
 */
export function createWorld(element, initialConfig, options={}) {
  const { lite=false, hand=idleHand, audio=silence, onStatus=()=>{}, onOpenPhoto=()=>{}, resolveAsset=id=>'/media/'+id+'/thumb' }=options
  let config=initialConfig
  const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const renderer=new T.WebGLRenderer({alpha:false,antialias:lite,powerPreference:'high-performance', preserveDrawingBuffer:false})
  renderer.autoClear=false
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.12
  renderer.domElement.setAttribute('role','img')
  renderer.domElement.setAttribute('aria-label','极光与星雪中的三维圣诞树，拖动旋转，滚动缩放')
  element.append(renderer.domElement)
  const scene=new T.Scene()
  scene.fog=new T.Fog(config.terrain.fog.color,config.terrain.fog.near,config.terrain.fog.far)
  const camera=new T.PerspectiveCamera(40,1,.3,150)
  let initialPosition=false
  const burstCentre=new T.Vector3(0,burstCenterY,0)
  const controls=new OrbitControls(camera,renderer.domElement)
  controls.enablePan=false
  controls.enableDamping=!reduce
  controls.dampingFactor=.085
  controls.minDistance=8
  controls.maxDistance=45
  controls.minPolarAngle=.55
  controls.maxPolarAngle=Math.PI*.55
  controls.target.set(0,.74,0)
  const sky=makeSky(lite,config)
  const tree=makeTree(lite,treeSettings(config,lite))
  const gallery=makeGallery(reduce,renderer)
  tree.root.add(gallery.root)
  let snow=snowfall(snowCount(config,lite),snowScale(config))
  const field=ground()
  scene.add(tree.root,snow,field.group)
  const hemisphere=new T.HemisphereLight('#b0e2f4','#323b36',1.23)
  scene.add(hemisphere)
  const cool=new T.DirectionalLight('#a0dfff',1.92)
  cool.position.set(-8,6,-6)
  const warm=new T.DirectionalLight('#ffe1a6',1.90)
  warm.position.set(6,5,9)
  const rim=new T.DirectionalLight('#69cba3',.77)
  rim.position.set(-6,3,7)
  scene.add(cool,warm,rim)
  // Cool sky light follows the theme's star tint (sky.stars.color); the upstream
  // tint maps to the upstream light colours exactly.
  function tintLights(next) {
    const tint=next.sky.stars.color
    const ratio=[1,3,5].map((i,k)=>parseInt(tint.slice(i,i+2),16)/[148,194,255][k])
    const scaled=(hex)=>new T.Color().setRGB(...[1,3,5].map((i,k)=>Math.min(255,parseInt(hex.slice(i,i+2),16)*ratio[k])/255),T.SRGBColorSpace)
    hemisphere.color.copy(scaled('#b0e2f4'))
    cool.color.copy(scaled('#a0dfff'))
  }
  tintLights(config)
  const generator=new T.PMREMGenerator(renderer)
  const studio=new RoomEnvironment()
  const environment=generator.fromScene(studio,.032)
  scene.environment=environment.texture
  scene.environmentIntensity=.39
  studio.dispose()
  generator.dispose()
  const worldPass=new WorldPass(sky,scene,camera)
  const composer=lite?null:new EffectComposer(renderer)
  const bloom=lite?null:new UnrealBloomPass(new T.Vector2(1,1),config.effects.bloom,.49,.59)
  const output=lite?null:new OutputPass()
  if(composer) {
    composer.addPass(worldPass)
    composer.addPass(bloom)
    composer.addPass(output)
  }
  let fogNear=0, mode='tree', frameId=0, prev=null, time=0, spread=0, floating=0, level=0, pixels=1, burstRadius=7, burstCore=7, status='', disposed=false
  // Opening assembly (0 → 1 over 4.2 s). Skipped with reduced motion, in the console preview and when tree.assemble is off;
  // at 1 everything (stardust, ornaments, garland, topper, photos) is already in its final place.
  let assemble=(reduce || options.mode==='preview' || !config.tree.assemble)?1:0
  let handOpen=false, lastHandX=0, handSpinTarget=0, handSpinCurrent=0
  const mouse={x:0,y:0,active:false,pinch:false}
  let activePointer=null
  const press={x:0,y:0,at:0}
  const surface=renderer.domElement
  // Placeholder cards (no uploaded photos) have nothing to open.
  const openPhoto=id=>{ if(id && !id.startsWith('default-'))onOpenPhoto(id) }
  function coordinates(event) {
    const rect=surface.getBoundingClientRect()
    if(!rect.width || !rect.height)return
    mouse.x=(event.clientX-rect.left)/rect.width*2-1
    mouse.y=1-(event.clientY-rect.top)/rect.height*2
    mouse.active=event.clientX>=rect.left && event.clientX<=rect.right && event.clientY>=rect.top && event.clientY<=rect.bottom
  }
  const down=event=>{
    if(event.button!==0 || activePointer!==null)return
    activePointer=event.pointerId
    coordinates(event)
    press.x=event.clientX; press.y=event.clientY; press.at=performance.now()
    if(event.pointerType==='touch') {
      const result=gallery.tap(camera,mouse.x,mouse.y)
      if(result.hit) {
        mouse.active=false
        openPhoto(result.open)
        return
      }
    }
    mouse.pinch=true
  }
  const up=event=>{
    if(event.pointerId!==activePointer)return
    activePointer=null
    mouse.pinch=false
    // A short mouse click (not a drag or a hold-to-burst) on a card opens it.
    if(event.type==='pointerup' && event.pointerType!=='touch' && performance.now()-press.at<350
      && Math.hypot(event.clientX-press.x,event.clientY-press.y)<6) {
      coordinates(event)
      openPhoto(gallery.hitTest(camera,mouse.x,mouse.y))
    }
    if(event.pointerType==='touch' || event.type==='pointercancel')mouse.active=false
  }
  const leave=()=>{ mouse.active=false }
  const blur=()=>{ activePointer=null; mouse.active=false; mouse.pinch=false }
  surface.addEventListener('pointermove',coordinates)
  surface.addEventListener('pointerleave',leave)
  surface.addEventListener('pointerdown',down)
  window.addEventListener('pointerup',up)
  window.addEventListener('pointercancel',up)
  window.addEventListener('blur',blur)
  function resize() {
    const w=element.clientWidth,h=element.clientHeight
    if(!w||!h)return
    const mobile=w<760, ratio=w/h
    pixels=Math.min(lite?1:1.45,window.devicePixelRatio||1)
    renderer.setPixelRatio(pixels)
    renderer.setSize(w,h,false)
    if(composer){composer.setPixelRatio(pixels);composer.setSize(w,h)}
    sky.resize(w,h)
    camera.aspect=ratio
    fogNear=mobile?8:0
    scene.fog.near=config.terrain.fog.near+fogNear
    if(!initialPosition) {
      camera.position.set(0,3.45,mobile?Math.min(44,Math.max(40,19.7/ratio)):29.5)
      camera.lookAt(controls.target)
      initialPosition=true
    }
    camera.setViewOffset(w,h,mobile?0:-w*.083,mobile?h*.095:-h*.005,w,h)
    // Burst ball sized from the camera's distance to its centre and the visible half extents, so it stays
    // whole on screen: a dense core plus a looser outer shell. Phones frame the tree high (view offset above)
    // under the message and countdown, so there the core keeps to the headroom left below them and the
    // shell to the screen width. aurora-noel's factors (core .86 / .62, shell 1.15 / .85) assume its portraitFit.
    const reach=camera.position.distanceTo(burstCentre)
    const halfHeight=reach*Math.tan(T.MathUtils.degToRad(camera.fov/2)), halfWidth=halfHeight*ratio
    burstCore=Math.max(3,Math.min(7,halfWidth*.86,halfHeight*(mobile?.36:.62)))
    burstRadius=Math.max(burstCore,Math.min(9.8,halfWidth*(mobile?.98:1.15),halfHeight*.85))
    camera.updateProjectionMatrix()
    controls.update()
  }
  const observer=new ResizeObserver(resize)
  observer.observe(element)
  resize()

  function tick(now) {
    if(disposed)return
    frameId=requestAnimationFrame(tick)
    const dt=prev===null?1/60:Math.min(.14,Math.max(0,(now-prev)/1000))
    prev=now
    if(!reduce)time+=dt
    controls.update()
    const current=hand.current
    const control=current.present && !mouse.pinch
      ? {x:current.x*2-1,y:1-current.y*2,active:current.gesture!=='fist',pinch:current.gesture==='pinch',hand:true}
      : mouse
    const handBurst=current.present && (current.gesture==='pinch'||current.gesture==='open')
    const burst=mouse.pinch || handBurst
    if(current.present && current.gesture==='open' && !mouse.pinch) {
      if(!handOpen) { handOpen=true; lastHandX=current.x }
      else {
        const dx=current.x-lastHandX
        lastHandX=current.x
        handSpinTarget+=dx*Math.PI*2.5
      }
    } else {
      handOpen=false
    }
    const nextSpin=fit(handSpinCurrent,handSpinTarget,10,dt)
    tree.root.rotation.y+=nextSpin-handSpinCurrent
    handSpinCurrent=nextSpin
    spread=fit(spread,burst?1:0,burst?7.6:5.9,dt)
    if(burst && spread>.999)spread=1
    if(!burst && spread<.0007)spread=0
    floating=fit(floating,mode==='float'?1:0,2.8,dt)
    level=fit(level,audio.current,6,dt)
    if(assemble<1) assemble=Math.min(1,assemble+dt/4.2)
    const galleryReveal=T.MathUtils.smoothstep(assemble,.78,1)
    gallery.root.visible=galleryReveal>.001
    gallery.root.scale.setScalar(Math.max(.001,galleryReveal))
    tree.frame({time,dt,spread,burstRadius,burstCore,floating,audio:level,pixels,reduce,assemble})
    snow.material.uniforms.time.value=time
    snow.material.uniforms.pixels.value=pixels
    sky.uniforms.time.value=time
    field.ringMaterial.opacity=.18+Math.sin(time*.8)*.045
    const hovered=gallery.frame(camera,control,time,dt,tree.root.rotation.y)
    const next=burst?'burst':hovered?'hover':'idle'
    if(next!==status){status=next;onStatus(next);surface.style.cursor=burst?'grabbing':hovered?'pointer':'grab'}
    if(composer)composer.render(dt)
    else {worldPass.renderToScreen=true;worldPass.render(renderer,null,null)}
  }
  frameId=requestAnimationFrame(tick)
  function photos(next) {
    const list=next.gallery.photos
    return list.length
      ? list.map(photo=>({id:photo.assetId,name:photo.caption,url:resolveAsset(photo.assetId,'thumb')}))
      : placeholderPhotos()
  }
  let placeholders=null
  function setPhotos(next) {
    if(!next.gallery.photos.length) gallery.update(placeholders??=photos(next))
    else gallery.update(photos(next))
  }
  setPhotos(config)

  function apply(next) {
    const previous=config
    config=next
    tree.update(treeSettings(next,lite))
    sky.update(next)
    tintLights(next)
    scene.fog.color.set(next.terrain.fog.color)
    scene.fog.near=next.terrain.fog.near+fogNear
    scene.fog.far=next.terrain.fog.far
    if(bloom)bloom.strength=next.effects.bloom
    if(next.weather.snow!==previous.weather.snow) {
      scene.remove(snow)
      snow.geometry.dispose()
      snow.material.dispose()
      snow=snowfall(snowCount(next,lite),snowScale(next))
      scene.add(snow)
    }
    if(next.gallery.photos!==previous.gallery.photos)setPhotos(next)
    // Switching the opening animation (console preview): on replays it, off shows the finished tree.
    if(next.tree.assemble!==previous.tree.assemble)assemble=next.tree.assemble && !reduce?0:1
  }

  return {
    apply,
    setMode(next){ mode=next },
    setPaused(next){
      if(disposed || next===(frameId===0))return
      cancelAnimationFrame(frameId)
      frameId=0
      if(!next){prev=null;frameId=requestAnimationFrame(tick)}
    },
    dispose(){
      disposed=true
      cancelAnimationFrame(frameId)
      observer.disconnect()
      controls.dispose()
      surface.removeEventListener('pointermove',coordinates)
      surface.removeEventListener('pointerleave',leave)
      surface.removeEventListener('pointerdown',down)
      window.removeEventListener('pointerup',up)
      window.removeEventListener('pointercancel',up)
      window.removeEventListener('blur',blur)
      gallery.dispose()
      sky.dispose()
      environment.dispose()
      scene.traverse(object=>{
        object.geometry?.dispose()
        object.material?.map?.dispose()
        object.material?.dispose()
      })
      bloom?.dispose()
      output?.dispose()
      composer?.dispose()
      renderer.dispose()
      surface.remove()
    },
  }
}
