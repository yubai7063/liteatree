import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { Pass } from 'three/addons/postprocessing/Pass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { makeSky } from './sky'
import { random } from './random'
import { burstCenterY, makeTree, startY, topperCenter, topperTop } from './tree'
import { GALAXY_FIT_POINTS } from './galaxy'
import { makeGallery } from './gallery'
import { placeholderPhotos } from './placeholders'
import { swipeAxis, swipeOffset, swipeStep } from './swipe'
import { BALL_SIZE, burstStart, openingAt, photosLength } from './opening'

const idleHand={current:{x:.5,y:.5,present:false,gesture:'idle'}}
const silence={current:0}

// TreeConfig → the settings object tree.js understands. Lite mode keeps the
// upstream ?lite budget (1500 particles, 80 boxes / bells at default counts).
export function treeSettings(config, lite) {
  const { tree, decor }=config
  return {
    particles:lite?Math.round(tree.particles/4):tree.particles,
    strands:lite?Math.round(tree.strands/4):tree.strands,
    boxes:lite?Math.round(decor.boxes*80/220):decor.boxes,
    bells:lite?Math.round(decor.bells*80/220):decor.bells,
    primary:tree.primary, accent:tree.accent,
    primaryEnabled:tree.primaryEnabled, primaryBrightness:tree.primaryBrightness, colorMix:tree.colorMix,
    accentEnabled:tree.accentEnabled, accentBrightness:tree.accentBrightness,
    garlandAccent:decor.garlandAccent.enabled, garlandAccentShare:decor.garlandAccent.share,
    box1:decor.boxColors[0], box2:decor.boxColors[1], bellColor:decor.bellColor,
    needles:tree.needles, topper:tree.topper, topperSize:tree.topperSize, garland:decor.garland,
    rotate:tree.rotate.enabled, rotateSpeed:tree.rotate.speed,
    style:config.theme==='galaxy-dream'?'galaxy':'classic',
  }
}
// Snow 0..0.5 is the version 1 range (up to 2000 flakes); above that it climbs to 16000 with flakes up to 40%
// larger, so a blizzard reads as one. Lite keeps the upstream ratio (570 per 2000) up to 2500.
function snowCount(config,lite) {
  const s=config.weather.snow
  const full=s<=.5 ? s*4000 : T.MathUtils.lerp(2000,16000,(s-.5)/.5)
  return Math.round(lite ? Math.min(2500,full*570/2000) : full)
}

const TAU=Math.PI*2
// Camera distance of the desktop framing.
const DESKTOP_DISTANCE=29.5
const fit=(a,b,speed,dt)=>T.MathUtils.damp(a,b,speed,dt)
// Burst ball limits (sizeBurst) as fractions of the room above and below the ball's centre on screen. Portrait phones:
// the free band between the heading and the dock (the shell may reach a little past it). Desktop and landscape: the
// screen height (the heading sits to the left, so the core may fill it; the shell may spill past the edges).
const ROOM={ band:{core:.92,shell:1.15}, screen:{core:1,shell:1.5} }

class WorldPass extends Pass {
  constructor(sky, scene, camera) {
    super()
    this.sky=sky
    this.scene=scene
    this.camera=camera
    this.needsSwap=false
    // Black veil over the sky and terrain (opacity 1 - the opening's reveal).
    this.veil=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
      uniforms:{opacity:{value:0}}, transparent:true, depthTest:false, depthWrite:false,
      vertexShader:'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader:'uniform float opacity; void main(){ gl_FragColor=vec4(0.,0.,0.,opacity); }',
    }))
    this.veil.frustumCulled=false
    this.veilScene=new T.Scene()
    this.veilScene.add(this.veil)
  }
  render(renderer, writeBuffer, readBuffer) {
    renderer.setRenderTarget(this.renderToScreen?null:readBuffer)
    renderer.clear()
    renderer.render(this.sky.scene,this.sky.camera)
    if(this.veil.material.uniforms.opacity.value>0)renderer.render(this.veilScene,this.sky.camera)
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
  const glowMaterial=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false})
  const glow=new T.Mesh(new T.PlaneGeometry(26,22),glowMaterial)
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
  return { group,ringMaterial,glowMaterial }
}

const snowVertex=`
  uniform float time; uniform float pixels; uniform float fade;
  attribute float seed; attribute float size;
  varying float vAlpha;
  void main(){
    vec3 p=position;
    p.y=mod(p.y-time*(.36+seed*.77)+32.,28.)-10.;
    p.x+=sin(time*.5+seed*37.+p.y*.32)*(.38+seed*.5);
    p.z+=cos(time*.39+seed*41.)*.53;
    vec4 mv=modelViewMatrix*vec4(p,1.);
    vAlpha=smoothstep(3.,11.,-mv.z)*(.24+seed*.61)*smoothstep(-9.5,-6.,p.y)*fade;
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

// Topper burst: when the tree is whole the topper throws a screen-filling shower of sparks that cool to the same
// snow dots and drift down. bt is seconds since the burst; after about BURST_LIFE they are gone.
const BURST_LIFE=7.2
const burstVertex=`
  uniform float bt, pixels, time, scale;
  uniform vec3 origin, warm, icy;
  attribute float seed, size;
  varying vec3 vColor;
  varying float vAlpha;
  void main(){
    float r1=fract(seed*73.13);
    float r2=fract(seed*19.37);
    float r3=fract(seed*41.71);
    float s=seed*6.2831853;
    float reach=(4.+pow(r1,.75)*24.)*scale;
    float dist=reach*(1.-exp(-bt*2.4));      // wide blast throws sparks across the whole viewport
    vec3 dir=vec3(position.x*1.35,position.y,position.z*1.35);
    vec3 p=origin+dir*dist;
    float fall=max(0.,bt-.35);               // then they cool and drift down like snow, swaying
    p.y-=fall*(.55+r2*.7)+fall*fall*.1;
    float sway=smoothstep(.25,1.4,bt);
    p.x+=sin(time*.55+s+p.y*.28)*(.32+r2*.55)*sway;
    p.z+=cos(time*.46+s*1.3)*(.32+r2*.55)*sway;
    float cool=smoothstep(.15,1.4,bt);
    vColor=mix(warm,icy,cool);
    float life=4.2+r3*2.8;
    float fade=smoothstep(0.,.06,bt)*(1.-smoothstep(life-2.,life,bt))*smoothstep(-10.5,-6.5,p.y);
    vAlpha=fade*mix(.95,.36+r1*.56,cool);
    vec4 mv=modelViewMatrix*vec4(p,1.);
    float sz=mix(size*2.,size*1.15,cool);
    gl_PointSize=clamp(sz*pixels*40./max(2.,-mv.z),1.5,32.);
    gl_Position=projectionMatrix*mv;
  }
`
const burstFragment=`
  varying vec3 vColor;
  varying float vAlpha;
  void main(){
    float r=length(gl_PointCoord-.5);
    float a=(1.-smoothstep(.07,.48,r))*vAlpha;
    if(a<.012)discard;
    gl_FragColor=vec4(vColor,a);
    #include <colorspace_fragment>
  }
`
function topperBurst(count) {
  const rng=random(9281), dirs=[], seeds=[], sizes=[], v=new T.Vector3()
  for(let i=0;i<count;i++){
    v.set(rng()*2-1,rng()*2-1,rng()*2-1)
    if(v.lengthSq()<1e-4)v.set(0,1,0)
    v.normalize(); v.y=v.y*.7+.12; v.normalize() // radiate wide in all directions so snowflakes fill the screen
    dirs.push(v.x,v.y,v.z)
    seeds.push(rng())
    sizes.push(.9+Math.pow(rng(),3)*4.2)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(dirs,3))
  geo.setAttribute('seed',new T.Float32BufferAttribute(seeds,1))
  geo.setAttribute('size',new T.Float32BufferAttribute(sizes,1))
  const uniforms={bt:{value:-1},pixels:{value:1},time:{value:0},scale:{value:1},
    origin:{value:new T.Vector3(0,8.2,0)},warm:{value:new T.Color('#fff0cf')},icy:{value:new T.Color().setRGB(.63,.81,1)}}
  const points=new T.Points(geo,new T.ShaderMaterial({uniforms,vertexShader:burstVertex,fragmentShader:burstFragment,
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}))
  points.frustumCulled=false
  points.visible=false
  return points
}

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
  const snow=new T.Points(geo,new T.ShaderMaterial({ uniforms:{time:{value:0},pixels:{value:1},fade:{value:1}},
    vertexShader:snowVertex,fragmentShader:snowFragment,transparent:true,depthWrite:false,toneMapped:false }))
  snow.frustumCulled=false
  return snow
}

/**
 * Render a tree from a resolved TreeConfig (see @tree/config).
 * options: { mode: 'view'|'preview', lite, resolveAsset(assetId,'thumb'|'large'), hand, audio, onStatus, onOpenPhoto(assetId), layout }
 * layout(): { top, bottom, elements } | null, the free band (canvas pixels) between the page's
 * heading text and its bottom buttons; portrait phones frame the tree and centre the enlarged photo in it.
 */
export function createWorld(element, initialConfig, options={}) {
  const { lite=false, hand=idleHand, audio=silence, onStatus=()=>{}, onOpenPhoto=()=>{}, resolveAsset=id=>'/media/'+id+'/thumb', layout=()=>null,
    onOpeningEnd=()=>{}, preload=false, autoStart=true, onProgress=()=>{}, onReady=()=>{} }=options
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
  let galleryView=null
  const controls=new OrbitControls(camera,renderer.domElement)
  controls.enablePan=false
  controls.enableDamping=!reduce
  controls.dampingFactor=.085
  controls.minDistance=8
  controls.maxDistance=45
  controls.minPolarAngle=.55
  controls.maxPolarAngle=Math.PI*.55
  controls.target.set(0,.74,0)
  // Portrait phones frame the tree inside the layout() band (camera distance plus a
  // vertical view offset); desktop and landscape keep the upstream framing.
  let userMoved=false, fitted=false
  controls.addEventListener('start',()=>{userMoved=true})
  const fitTarget=controls.target.clone()
  const fitDirection=new T.Vector3(0,2.71,42).normalize()
  const fitCamera=new T.PerspectiveCamera(40,1,.3,150)
  // Topper tip (topperTop, tree.js), the gift pile's lowest front edge, and its left and right sides
  // (tree.js: boxes stand on
  // startY-.41, about 90% within 6.6 of the trunk, half within 5.8).
  // 鎏金星河's galaxy disc is wider than the gift pile, so the disc sets its outline (galaxy.js).
  const CLASSIC_FIT=[new T.Vector3(0,-5.95,6.6),new T.Vector3(-5.8,-5.95,0),new T.Vector3(5.8,-5.95,0)]
  const GALAXY_FIT=GALAXY_FIT_POINTS.map(p=>new T.Vector3(...p))
  const fitStyle=next=>treeSettings(next,lite).style
  const outline=next=>[new T.Vector3(0,topperTop(next.tree),0),...(fitStyle(next)==='galaxy'?GALAXY_FIT:CLASSIC_FIT)]
  let fitPoints=outline(config)
  const fitPoint=new T.Vector3()
  function measureFit(distance,w,h) {
    fitCamera.position.copy(fitTarget).addScaledVector(fitDirection,distance)
    fitCamera.lookAt(fitTarget)
    fitCamera.updateMatrixWorld()
    let top=Infinity,bottom=-Infinity,left=Infinity,right=-Infinity
    for(const point of fitPoints) {
      fitPoint.copy(point).project(fitCamera)
      const x=(fitPoint.x+1)/2*w, y=(1-fitPoint.y)/2*h
      top=Math.min(top,y); bottom=Math.max(bottom,y); left=Math.min(left,x); right=Math.max(right,x)
    }
    return {top,bottom,width:right-left}
  }
  function portraitFit(w,h,band) {
    if(!band)return null
    const top=band.top+12, bottom=band.bottom-10
    if(bottom-top<h*.3)return null
    fitCamera.aspect=w/h
    fitCamera.updateProjectionMatrix()
    let near=8, far=140
    for(let i=0;i<32;i++) {
      const middle=(near+far)/2, size=measureFit(middle,w,h)
      if(size.bottom-size.top<=bottom-top && size.width<=w*.98)far=middle
      else near=middle
    }
    const size=measureFit(far,w,h)
    return {distance:far,offsetY:(size.top+size.bottom)/2-(top+bottom)/2}
  }
  const sky=makeSky(lite,config)
  const tree=makeTree(lite,treeSettings(config,lite))
  const gallery=makeGallery(reduce,renderer,{kind:lite?'lite':'full',look:()=>config.tree,centerY:burstCenterY})
  tree.root.add(gallery.root)
  let snow=snowfall(snowCount(config,lite),snowScale(config))
  const burstPoints=topperBurst(lite?450:2000)
  const field=ground()
  scene.add(tree.root,snow,field.group,burstPoints)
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
  const skipAssemble=reduce || options.mode==='preview' || !config.tree.assemble
  // Pages open with the topper sketch → drop and stardust ball → spiral climb that builds the tree (opening.js) instead. openingTime counts up while it runs and is null otherwise. options.opening false skips it.
  let openingTime=!skipAssemble && options.opening!==false?0:null
  let assemble=skipAssemble || openingTime!==null?1:0
  // The photos' entry, 0..1. It outlasts the opening, and follows the intro vortex too.
  let photosIn=skipAssemble?1:0
  // The ball the photos' stardust floats in: the opening's, kept until the photos hang.
  let strayCore=7
  // Seconds since the topper burst (opening.js): -1 before it fires, counts on past the opening until the sparks die.
  let burstClock=-1
  const realBurstStart=burstStart(lite)
  let openingEnded=false, openingFrozen=false, preloading=Boolean(preload), warmupDone=!preload, startRequested=Boolean(autoStart)
  function releasePreload() {
    if(!preloading || !warmupDone || !startRequested || disposed)return
    preloading=false
    prev=null
  }
  function endOpening() {
    if(openingEnded)return
    openingEnded=true
    onOpeningEnd()
  }
  let handSpinGesture=null, lastHandX=0, handSpinTarget=0, handSpinCurrent=0
  const mouse={x:0,y:0,active:false,pinch:false}
  const NO_INPUT={x:0,y:0,active:false,pinch:false} // the photos ignore the pointer until the opening is over
  let activePointer=null
  const press={x:0,y:0,at:0}
  const surface=renderer.domElement
  // A press on the enlarged photo: { id, touch, from (NDC), dx, dy, axis }. Sideways it swipes to the next or previous
  // photo, still it is a tap (or, with the mouse, after HOLD ms the usual hold-to-burst).
  const HOLD=250
  let swipe=null, slide=0
  function endSwipe() {
    swipe=null
    mouse.swipe=false
  }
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
    if(event.target!==surface || event.button!==0)return
    if(activePointer!==null){endSwipe();return} // a second finger: pinch zoom
    activePointer=event.pointerId
    coordinates(event)
    // During the opening a press only turns the view (OrbitControls), also when it is held past the end.
    if(openingTime!==null){press.at=-Infinity;return}
    press.x=event.clientX; press.y=event.clientY; press.at=performance.now()
    const touch=event.pointerType==='touch'
    const enlarged=touch || !hand.current.present ? gallery.swipeTarget(camera,mouse.x,mouse.y,touch) : null
    if(enlarged) {
      swipe={id:enlarged,touch,from:{x:mouse.x,y:mouse.y},dx:0,dy:0,axis:null}
      mouse.swipe=true
      controls.enableRotate=false // the photo moves, not the tree; pinch zoom still works
      return
    }
    if(touch) {
      if(gallery.tap(camera,mouse.x,mouse.y)) {
        mouse.active=false
        return
      }
    }
    mouse.pinch=true
  }
  const move=event=>{
    coordinates(event)
    if(!swipe || event.pointerId!==activePointer)return
    swipe.dx=event.clientX-press.x; swipe.dy=event.clientY-press.y
    swipe.axis??=swipeAxis(swipe.dx,swipe.dy)
  }
  const up=event=>{
    if(event.pointerId!==activePointer)return
    activePointer=null
    mouse.pinch=false
    controls.enableRotate=true
    if(swipe && event.type==='pointerup') {
      move(event)
      const {id,touch,from,dx,dy,axis}=swipe
      const step=axis==='x'?swipeStep(dx,dy):0, next=step?gallery.neighbour(id,step):null
      if(next)gallery.enlarge(camera,next,touch,mouse.x,mouse.y,from)
      else if(touch && !axis)openPhoto(id)
    }
    endSwipe()
    // A short mouse click (not a drag or a hold-to-burst) on a card opens it.
    if(event.type==='pointerup' && event.pointerType!=='touch' && performance.now()-press.at<350
      && Math.hypot(event.clientX-press.x,event.clientY-press.y)<6) {
      coordinates(event)
      openPhoto(gallery.hitTest(camera,mouse.x,mouse.y))
    }
    if(event.pointerType==='touch' || event.type==='pointercancel')mouse.active=false
  }
  // ← → switch the enlarged photo like a swipe. Dialogs (the full-screen view has its own keys) and fields keep theirs.
  const key=event=>{
    const step=event.key==='ArrowRight'?1:event.key==='ArrowLeft'?-1:0
    if(!step || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey)return
    if(activePointer!==null || hand.current.present || document.querySelector('dialog[open]'))return
    if(event.target.closest?.('input,textarea,select,[contenteditable],[role=slider],[role=dialog]'))return
    const {id,touch}=gallery.enlarged(), next=id && gallery.neighbour(id,step)
    if(!id)return
    event.preventDefault()
    if(next)gallery.enlarge(camera,next,touch,mouse.x,mouse.y,mouse)
  }
  const leave=()=>{ mouse.active=false }
  const blur=()=>{ endSwipe(); controls.enableRotate=true; activePointer=null; mouse.active=false; mouse.pinch=false }
  surface.addEventListener('pointermove',move)
  surface.addEventListener('pointerleave',leave)
  // Capturing on the parent, so it runs before OrbitControls sees the press.
  element.addEventListener('pointerdown',down,true)
  window.addEventListener('pointerup',up)
  window.addEventListener('pointercancel',up)
  window.addEventListener('blur',blur)
  window.addEventListener('keydown',key)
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
    // Portrait phones: the tree and the enlarged photo share the free band, when there is a usable one.
    const band=mobile && ratio<.9?layout():null
    const framing=portraitFit(w,h,band)
    if(framing && !userMoved) {
      camera.position.copy(fitTarget).addScaledVector(fitDirection,framing.distance)
      controls.maxDistance=Math.max(45,framing.distance*1.2)
      camera.lookAt(controls.target)
      initialPosition=fitted=true
    } else if(!initialPosition || (fitted && !userMoved)) {
      // First frame, or a fitted portrait view turned landscape: back to the upstream framing.
      camera.position.set(0,3.45,mobile?Math.min(44,Math.max(40,19.7/ratio)):DESKTOP_DISTANCE)
      controls.maxDistance=45
      camera.lookAt(controls.target)
      initialPosition=true
      fitted=false
    }
    camera.setViewOffset(w,h,mobile?0:-w*.083,framing?framing.offsetY:mobile?h*.095:-h*.005,w,h)
    camera.updateProjectionMatrix()
    controls.update()
    galleryView={width:w,height:h,band:band && band.bottom-band.top>h*.3?{top:band.top,bottom:band.bottom}:null}
    // Portrait phones watch from further away: the opening's topper climbs larger, to look as big as on desktop.
    topperZoom=framing?T.MathUtils.clamp(framing.distance/DESKTOP_DISTANCE,1,1.7):1
    burstReach=-1
    sizeBurst()
  }
  // Burst ball sized from the camera's distance to its centre and the visible half extents, so it stays whole
  // on screen: a dense core plus a looser outer shell (aurora-noel's factors; portrait phones are framed by
  // portraitFit above). Runs after the camera and view offset are settled, and again whenever the camera
  // distance changes outside resize (zoom), from tick().
  // tree.burstSize 0..1 scales both by 0.9..1.8 (0.5 → 1.35). However large, the core stays inside the free band
  // between the heading and the dock (portrait) or the screen, so it keeps clear of the countdown and buttons.
  let burstReach=0, burstScale=0, burstOpening=false, topperZoom=1
  const burstOnScreen=new T.Vector3()
  function sizeBurst() {
    const reach=camera.position.distanceTo(burstCentre), opening=openingTime!==null, scale=.9+.9*(opening?BALL_SIZE:config.tree.burstSize)
    if(Math.abs(reach-burstReach)<1e-4 && scale===burstScale && opening===burstOpening)return
    burstReach=reach; burstScale=scale; burstOpening=opening
    const halfHeight=reach*Math.tan(T.MathUtils.degToRad(camera.fov/2)), halfWidth=halfHeight*camera.aspect
    // Room above and below the centre, in world units at its depth.
    // The opening hides the heading and the dock, so its ball gets the whole screen on phones too.
    const h=galleryView?.height||element.clientHeight||1, band=opening?null:galleryView?.band
    camera.updateMatrixWorld()
    const y=(1-burstOnScreen.copy(burstCentre).project(camera).y)/2*h, perPixel=2*halfHeight/h
    const coreRoom=Math.max(0,band?Math.min(y-band.top,band.bottom-y):Math.min(y,h-y))*perPixel
    const room=band?ROOM.band:ROOM.screen
    burstCore=Math.max(3,Math.min(Math.min(7,halfWidth*.86,halfHeight*.62)*scale,coreRoom*room.core))
    burstRadius=Math.max(burstCore,Math.min(Math.min(9.8,halfWidth*1.15,halfHeight*.85)*scale,coreRoom*room.shell))
  }
  const observer=new ResizeObserver(resize)
  const observed=new Set()
  function observeLayout() {
    for(const node of layout()?.elements??[]) {
      if(observed.has(node))continue
      observed.add(node)
      observer.observe(node)
    }
  }
  observer.observe(element)
  observeLayout()
  // Mobile browser toolbars change the visible height without resizing any element.
  window.visualViewport?.addEventListener('resize',resize)
  resize()

  function tick(now) {
    if(disposed)return
    frameId=requestAnimationFrame(tick)
    if(preloading)return
    const dt=prev===null?1/60:Math.min(.14,Math.max(0,(now-prev)/1000))
    prev=now
    if(!reduce)time+=dt
    controls.update()
    sizeBurst()
    if(swipe && !swipe.touch && !swipe.axis && now-press.at>HOLD){endSwipe();mouse.pinch=true}
    slide=swipe?.axis==='x'
      ? swipeOffset(swipe.dx,Boolean(gallery.neighbour(swipe.id,swipe.dx<0?1:-1)))
      : Math.abs(slide)<.5?0:fit(slide,0,9,dt)
    if(galleryView)galleryView.slide=slide
    const current=hand.current
    const control=current.present && !mouse.pinch && !mouse.swipe
      ? {x:current.x*2-1,y:1-current.y*2,active:current.gesture!=='fist',pinch:current.gesture==='pinch',hand:true}
      : mouse
    const handBurst=current.present && (current.gesture==='pinch'||current.gesture==='open')
    // A hold (mouse/touch/hand) bursts while held; the 星光漂浮 button holds the same burst until switched back.
    let opening=null
    if(openingTime!==null) {
      if(!openingFrozen)openingTime+=dt
      opening=openingAt(openingTime,lite)
      if(opening.done){opening=null;openingTime=null}
    }
    if(!opening)endOpening()
    // While the opening runs it owns the burst: holds and the 星光漂浮 button wait until it ends.
    const held=!opening && (mouse.pinch || handBurst)
    const burst=held || (!opening && mode==='float')
    const spinGesture=current.present && !mouse.pinch && (current.gesture==='open' || current.gesture==='fist')
      ? current.gesture
      : null
    if(spinGesture) {
      if(handSpinGesture!==spinGesture) { handSpinGesture=spinGesture; lastHandX=current.x }
      else {
        const dx=current.x-lastHandX
        lastHandX=current.x
        handSpinTarget+=dx*Math.PI*2.5
      }
    } else {
      handSpinGesture=null
    }
    const nextSpin=fit(handSpinCurrent,handSpinTarget,10,dt)
    tree.root.rotation.y+=nextSpin-handSpinCurrent
    handSpinCurrent=nextSpin
    spread=fit(spread,burst?1:0,burst?7.6:5.9,dt)
    if(burst && spread>.999)spread=1
    if(!burst && spread<.0007)spread=0
    // Float-mode weight: follows spread's pace so the trunk dissolves and returns with the foliage.
    floating=fit(floating,mode==='float'?1:0,mode==='float'?7.6:5.9,dt)
    if(floating<.0007)floating=0
    level=fit(level,audio.current,6,dt)
    if(assemble<1) assemble=Math.min(1,assemble+dt/4.2)
    field.group.visible=config.theme!=='galaxy-dream'
    // The background (sky, terrain, ground, snow) reveals quickly with the topper burst; needles and gifts keep the
    // slower reveal (tree.js).
    const world=opening?opening.world:1
    worldPass.veil.material.uniforms.opacity.value=1-world
    field.glowMaterial.opacity=world
    snow.material.uniforms.fade.value=world
    // The topper burst: fires when the opening reaches its moment, then runs on in real time past the opening's end.
    if(openingTime!==null)burstClock=openingTime>=realBurstStart?openingTime-realBurstStart:-1
    else if(burstClock>=0 && burstClock<BURST_LIFE)burstClock+=dt
    burstPoints.visible=burstClock>=0 && burstClock<BURST_LIFE
    if(burstPoints.visible){
      const u=burstPoints.material.uniforms
      u.bt.value=burstClock; u.time.value=time; u.pixels.value=pixels; u.scale.value=config.tree.topperBurst??1
      u.origin.value.set(0,topperCenter(config.tree),0)
    }
    if(opening)photosIn=opening.photos
    else if(assemble<.8)photosIn=0
    else if(photosIn<1)photosIn=Math.min(1,photosIn+dt/photosLength(lite))
    tree.frame({time,dt,spread,burstRadius,burstCore,floating,audio:level,pixels,reduce,assemble,opening,topperZoom})
    snow.material.uniforms.time.value=time
    snow.material.uniforms.pixels.value=pixels
    sky.uniforms.time.value=time
    field.ringMaterial.opacity=(.18+Math.sin(time*.8)*.045)*world
    if(opening || photosIn===0)strayCore=burstCore
    const hovered=gallery.frame(camera,opening?NO_INPUT:control,time,dt,tree.root.rotation.y,galleryView,photosIn,
      {core:strayCore,gather:opening?opening.gather:1,turn:opening?opening.turn:0,shown:T.MathUtils.smoothstep(assemble,.15,.5),time,pixels,audio:level})
    const next=held?'burst':hovered?'hover':'idle'
    if(next!==status){status=next;onStatus(next);surface.style.cursor=held?'grabbing':hovered?'pointer':'grab'}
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
  if(preloading) {
    const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    ;(async()=>{
      onProgress(.45)
      await nextFrame()
      if(disposed)return
      try {
        renderer.compile(sky.scene,sky.camera)
        renderer.compile(scene,camera)
        if(composer)composer.render(0)
        else {worldPass.renderToScreen=true;worldPass.render(renderer,null,null)}
      } catch {}
      // That frame shows the finished tree. Wipe it before the browser paints, or it flashes up when the password
      // gate goes, until the opening draws its first frame.
      renderer.setRenderTarget(null)
      renderer.clear()
      if(disposed)return
      onProgress(.65)
      await gallery.whenReady(p=>{ if(!disposed)onProgress(.65+p*.35) }, 6000)
      if(disposed)return
      await nextFrame()
      if(disposed)return
      onProgress(1)
      warmupDone=true
      onReady()
      releasePreload()
    })()
  } else {
    onProgress(1)
    onReady()
  }

  function apply(next) {
    const previous=config
    config=next
    tree.update(treeSettings(next,lite))
    if(fitStyle(next)!==fitStyle(previous) || topperTop(next.tree)!==topperTop(previous.tree)) {
      fitPoints=outline(next)
      resize()
    }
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
    if(next.tree.assemble!==previous.tree.assemble)photosIn=assemble=next.tree.assemble && !reduce?0:1
  }

  return {
    apply,
    setMode(next){ mode=next },
    start(){
      observeLayout()
      resize()
      startRequested=true
      releasePreload()
    },
    replayOpening(){
      openingTime=0;openingFrozen=openingEnded=false
      assemble=1;burstClock=-1
      // The tree has turned since: face the camera again (the screen goes black now), or the topper is drawn edge-on.
      tree.root.rotation.y=Math.atan2(camera.position.x-controls.target.x,camera.position.z-controls.target.z)
    },
    skipOpening(){ if(openingTime!==null){openingTime=Infinity;photosIn=1;burstClock=BURST_LIFE} },
    // Dev aid (not in index.d.ts): jump the opening to t seconds; freeze keeps it there for screenshots.
    seekOpening(t,freeze=false){ if(openingTime!==null){openingTime=t;openingFrozen=freeze} },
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
      window.visualViewport?.removeEventListener('resize',resize)
      controls.dispose()
      surface.removeEventListener('pointermove',move)
      surface.removeEventListener('pointerleave',leave)
      element.removeEventListener('pointerdown',down,true)
      window.removeEventListener('pointerup',up)
      window.removeEventListener('pointercancel',up)
      window.removeEventListener('blur',blur)
      window.removeEventListener('keydown',key)
      gallery.dispose()
      sky.dispose()
      environment.dispose()
      scene.traverse(object=>{
        object.geometry?.dispose()
        object.material?.map?.dispose()
        object.material?.dispose()
      })
      worldPass.veil.geometry.dispose()
      worldPass.veil.material.dispose()
      bloom?.dispose()
      output?.dispose()
      composer?.dispose()
      renderer.dispose()
      surface.remove()
    },
  }
}
