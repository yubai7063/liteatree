import * as T from 'three'
import { random } from './random'
import { stardustShares } from '@tree/config/stardust'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { makeGalaxy } from './galaxy'
import { CLIMB_SIZE, CLOSE_UP, climbTime, homeAt, openingGLSL } from './opening'

const TAU = Math.PI * 2
const startY = -5.5
const height = 13.1
const radius = 5.15
const color = value => new T.Color(value)
const dummy = new T.Object3D()
const up = new T.Vector3(0, 1, 0)

function widthAt(t) { return radius * Math.pow(Math.max(0, 1-t), .82) * (.85+.15*Math.min(1,t*10)) }

// The upstream flattened ellipsoid (22 x 12.9 x 13). It now only seeds the intro vortex (drift and the
// ornaments' swirl), which was tuned against it; the burst itself uses burstTarget below.
function introTarget(rng) {
  const yaw=rng()*TAU
  const vertical=rng()*2-1
  const reach=Math.pow(rng(),.36)
  const horizontal=Math.sqrt(1-vertical*vertical)*reach
  return new T.Vector3(Math.cos(yaw)*horizontal*22,1.5+vertical*reach*12.9,Math.sin(yaw)*horizontal*13)
}

// Burst shape: a ball of light centred on the tree (aurora-noel b98beb8 / adead90). Returns an offset in the
// unit ball; scene.js sizes it to the screen. Length 0..1 lands in the dense core (radius burstCore), 1..2 in
// the sparse outer shell (burstCore..burstRadius). inner/outer bias the radial spread toward the surface.
const burstCenterY = startY + height * .5
// Toppers ride into the middle of the burst ball and back. The stardust moves linearly in spread
// (pointVertex), so a linear blend keeps the topper in step with it; spread is already damped in scene.js.
// The resting point sits a little above the ball's centre: the photo cards' top row (gallery.js, up to
// y≈1.8 on the radius-8 ring) would otherwise pass in front of it; from the default and portrait cameras
// this clears them and still reads as the middle of the ball, whose top spills past the screen edge.
const topperBurstY = burstCenterY + 1.3
function topperHeight(top, spread) { return T.MathUtils.lerp(top, topperBurstY, spread) }
function burstTarget(rng, inner = .28, outer = 1) {
  const yaw=rng()*TAU
  const vertical=rng()*2-1
  const horizontal=Math.sqrt(1-vertical*vertical)
  const reach=(inner+(outer-inner)*Math.pow(rng(),.42))*(.94+rng()*.12)
  return new T.Vector3(Math.cos(yaw)*horizontal*reach,vertical*reach,Math.sin(yaw)*horizontal*reach)
}

function dissolveDuringBurst(material, dissolve) {
  material.onBeforeCompile=shader=>{
    shader.uniforms.treeDissolve=dissolve
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSprigPosition;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSprigPosition = position;')
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float treeDissolve;\nvarying vec3 vSprigPosition;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (treeDissolve > 0.0) {
          vec3 cell = floor(vSprigPosition * 8.0);
          float threshold = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          if (threshold < treeDissolve) discard;
        }
      `)
  }
}
// Needle palettes (TreeConfig.tree.needles). spruce is upstream.
const NEEDLES={
  spruce:{ shades:['#10382d','#204e38','#235641','#142f28','#2b614b','#19503b','#3e715c'], frosts:['#5d8473','#809d8c','#bacfbf'], frost:.15 },
  frost:{ shades:['#1d3a3c','#2c4f50','#36605e','#223f42','#47706c','#2a4a4c','#5d8580'], frosts:['#a9c4c6','#c9dcdc','#eef6f5'], frost:.55 },
  emerald:{ shades:['#0b4a2e','#14613a','#1a7044','#0d3d27','#22804f','#126040','#2f9460'], frosts:['#5fa27c','#7fbf95','#b5dcc0'], frost:.1 },
}
function needleGeometry(lite, variant='spruce') {
  const rng = random(5479)
  const vertices=[], colors=[], wood=[]
  const palette=NEEDLES[variant]??NEEDLES.spruce
  const shades=palette.shades.map(color)
  const frosts=palette.frosts.map(color)
  const tip = new T.Vector3(), branch = new T.Vector3()
  const stock = new T.CylinderGeometry(.61,1,1,5,1).toNonIndexed()
  const branches = lite ? 17 : 23
  for(let tier=0; tier<branches; tier++) {
    const level=.055+tier/(branches-1)*.917
    const spokes=Math.round(17-level*9)
    for(let j=0; j<spokes; j++) {
      const theta=(j/spokes)*TAU+tier*.83+(rng()-.5)*.30
      const length=widthAt(level)*(.76+.30*rng())
      const y=startY+height*level+(rng()-.5)*.34
      const x=Math.cos(theta), z=Math.sin(theta)
      const lift=(rng()-.41)*.41+.17
      const curl=.54+length*.065
      const curve = new T.CubicBezierCurve3(
        new T.Vector3(x*.12,y,z*.12),
        new T.Vector3(x*length*.40,y-.36,z*length*.40),
        new T.Vector3(x*length*.76,y+lift-curl,z*length*.76),
        new T.Vector3(x*length,y+lift,z*length)
      )
      for(let k=0; k<4; k++) {
        const a=curve.getPoint(k/4), b=curve.getPoint((k+1)/4)
        branch.subVectors(b,a)
        dummy.position.copy(a).lerp(b,.5)
        dummy.quaternion.setFromUnitVectors(up,tip.copy(branch).normalize())
        const thickness=(.027+length*.011)*(1-k*.17)
        dummy.scale.set(thickness,branch.length(),thickness)
        dummy.updateMatrix()
        wood.push(stock.clone().applyMatrix4(dummy.matrix))
      }
      const sprigs=lite?18:35
      for(let k=0;k<sprigs;k++) {
        const u=.08+k/sprigs*.91
        const node=curve.getPoint(u)
        const angle=theta+(k%2?1:-1)*(.29+rng()*1.32)
        const alongX=Math.cos(angle), alongZ=Math.sin(angle)
        const sprigLength=(.10+length*.175)*Math.pow(1-u,.45)*(.64+.61*rng())
        const sprigRise=.14+rng()*.55
        const needles=lite?8:15
        const spruce=shades[Math.floor(rng()*shades.length)]
        const under=rng()<.22
        for(let n=0;n<needles;n++) {
          const v=(n+.4)/needles, spin=n*2.399963+(rng()-.5)*.78
          const xx=node.x+alongX*sprigLength*v
          const zz=node.z+alongZ*sprigLength*v
          const yy=node.y+sprigLength*v*sprigRise
          const slender=(.095+rng()*.17+length*.016)*(1-v*.55)
          const ox=Math.cos(spin)*Math.sin(angle), oz=-Math.cos(spin)*Math.cos(angle)
          const oy=Math.sin(spin)*.78+(under?-.17:.22)
          const blade=.012+rng()*.019
          const blX=Math.sin(angle)*blade, blZ=-Math.cos(angle)*blade
          vertices.push(xx-blX,yy-.007,zz-blZ,xx+blX,yy+.009,zz+blZ,
            xx+(ox+alongX*.40)*slender,yy+oy*slender,zz+(oz+alongZ*.40)*slender)
          const frost=oy>.31 && rng()<palette.frost && u>.49
          const shade=frost?frosts[Math.floor(rng()*frosts.length)]:spruce
          const value=.52+rng()*.48
          colors.push(spruce.r*.48,spruce.g*.48,spruce.b*.48,
            spruce.r*value,spruce.g*value,spruce.b*value,shade.r*1.15,shade.g*1.15,shade.b*1.15)
        }
      }
    }
  }
  stock.dispose()
  const needles=new T.BufferGeometry()
  needles.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  needles.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  needles.computeVertexNormals()
  const branchesGeo=mergeGeometries(wood)
  wood.forEach(g=>g.dispose())
  return { needles, branches: branchesGeo }
}

// The garland's spiral, also the topper's way up in the opening: t 0..1 from the foot of the tree to its tip.
const TURNS=7.15, SPIRAL_FOOT=.088, SPIRAL_SPAN=.876
function spiralAt(t, braid=0) {
  const k=SPIRAL_FOOT+SPIRAL_SPAN*t
  const a=t*TAU*TURNS
  const twist=t*TAU*35
  const r=widthAt(k)*1.025+.095+Math.cos(a*2+.8)*.07+Math.cos(twist)*braid
  const y=startY+height*k+Math.sin(a*2+.9)*.115+Math.sin(twist)*braid
  return new T.Vector3(Math.cos(a)*r,y,Math.sin(a)*r)
}
// When (0..1 of the climb's time) the topper flies past a point of the tree: the turn of the spiral nearest in height,
// at the point's own angle. The same formula runs in pointVertex.
function spiralPass({x,y,z}) {
  const turn=T.MathUtils.clamp(((y-startY)/height-SPIRAL_FOOT)/SPIRAL_SPAN*TURNS,.5,TURNS-.5), n=Math.atan2(z,x)/TAU
  return climbTime((Math.floor(turn-n+.5)+n)/TURNS)
}
// The topper's drop: straight down out of the ball's middle, then swinging into the start of the spiral, so it
// goes on into the climb without a corner. At t 1 it moves at the drop's straight-line length per t.
const makeDrop=()=>{
  const from=new T.Vector3(0,topperBurstY,0), to=spiralAt(0), length=from.distanceTo(to)
  const out=spiralAt(1e-3).sub(to).setLength(length/3)
  return new T.CubicBezierCurve3(from,from.clone().setY(topperBurstY-length/3),to.clone().sub(out),to)
}
const SETTLE_OFF=-9

const pointVertex=`
  uniform float time;
  uniform float spread;
  uniform float burstRadius;
  uniform float burstCore;
  uniform vec3 burstCenter;
  uniform float pixels;
  uniform float audio;
  uniform float garland;
  uniform float assemble;
  // Opening (scene.js opening timeline); the defaults leave the points untouched.
  // gather 0..1: burst-ball points fly in from far outside (1 = arrived), roughly in the order they leave again.
  // settle -TRAVEL..1: points go home in the order the topper flew past them (spiralPass, homeAt);
  // they come out of the burst ball. Below -1 = off, spread rules.
  // grow: garland bulbs light up to this height fraction of the tree (2 = all lit).
  // fade: overall brightness.
  uniform float gather;
  uniform float settle;
  uniform float turn; // radians the opening's ball still has to turn
  ${openingGLSL}
  uniform float grow;
  uniform float fade;
  uniform float scale; // on-screen size, for glows on scaled objects
  const float treeBase=${startY.toFixed(3)};
  const float treeHeight=${height.toFixed(3)};
  attribute vec3 drift;
  attribute vec4 sphere;
  attribute vec3 color;
  attribute float seed;
  attribute float size;
  attribute float kind;
  varying vec3 vColor;
  varying float vKind;
  varying float vBurst;
  varying float vFade;
  void main(){
    float s=seed*6.283185;
    // Independent random numbers, so distance, timing and direction do not move points in groups.
    vec3 chance=fract(vec3(seed*127.13,seed*311.71,seed*74.37));
    // sphere.w 1: burst into the ball (length 0..1 core, 1..2 outer shell); 0: stay at position+drift.
    float reach=length(sphere.xyz);
    vec3 heading=reach>0.?sphere.xyz/reach:vec3(0.);
    float sphereRadius=reach<=1.?reach*burstCore:mix(burstCore,burstRadius,reach-1.);
    vec3 target=mix(position+drift,burstCenter+heading*sphereRadius,sphere.w);
    float treeT=clamp((position.y-treeBase)/treeHeight,0.,1.);
    float expansion=spread;
    float home=1., pass=seed;
    if(settle>-1.){
      float ring=clamp((treeT-${SPIRAL_FOOT})/${SPIRAL_SPAN}*${TURNS},.5,${TURNS}-.5);
      float n=atan(position.z,position.x)/6.283185;
      pass=climbTime((floor(ring-n+.5)+n)/${TURNS});
      home=homeAt(settle,pass);
      expansion=spread*(1.-home*home*(3.-2.*home));
    }
    vec3 p=mix(position,target,expansion);
    p+=expansion*vec3(sin(time*.61+s)*.61,cos(time*.48+s)*.56,sin(time*.54+s)*.62);
    float particleT=clamp(assemble/.72,0.,1.);
    float intro=1.-particleT;
    float vortex=pow(intro,1.5);
    if(vortex>.0001){
      vec3 outer=position+drift*(1.3+.7*seed);
      outer.y+=sin(s+intro*4.)*1.8*vortex;
      p=mix(p,outer,vortex);
      float dist=length(p.xz);
      float spin=vortex*(9.5+14./(1.5+dist*.35)+seed*2.8);
      float cs=cos(spin), sn=sin(spin);
      p.xz=vec2(p.x*cs-p.z*sn,p.x*sn+p.z*cs);
    }
    float arrive=1.;
    if(gather<1. && sphere.w>0.){
      arrive=clamp((gather-(pass*.5+chance.x*.5)*.5)/.5,0.,1.);
      float ease=1.-pow(1.-arrive,2.4);
      // Start outside the ball around the point's own heading, at any distance, then curl in.
      vec3 away=normalize((reach>0.?heading:vec3(sin(s),cos(s*1.7),cos(s)))+(chance.zxy-.5)*1.1);
      vec3 from=burstCenter+away*burstRadius*(1.2+1.9*chance.y);
      vec3 q=mix(from,p,ease)-burstCenter;
      float curl=(1.-ease)*(chance.z*2.4-1.7);
      float cc=cos(curl), cn=sin(curl);
      p=burstCenter+vec3(q.x*cc-q.z*cn,q.y,q.x*cn+q.z*cc);
    }
    // The whole ball turns, incoming points included, or they would be dragged through its axis.
    if(turn!=0.){
      float angle=turn*expansion;
      float tc=cos(angle), ts=sin(angle);
      p.xz=vec2(p.x*tc-p.z*ts,p.x*ts+p.z*tc);
    }
    float wave=.5+.5*sin(time*(1.3+seed*3.)+s*4.);
    vBurst=smoothstep(0.06,.78,expansion);
    float chase=pow(.5+.5*sin(position.y*1.58-time*1.85),3.);
    float sparkle=mix(.67+.68*pow(wave,2.),.93+.21*wave+.23*chase,garland);
    float garlandFade=mix(1.,smoothstep(.64,.95,assemble),garland);
    float head=0.;
    if(grow<1.5 && garland>.5){
      head=exp(-pow((grow-treeT)*38.,2.));
    }
    vColor=color*(sparkle+audio*.35)*(1.+.62*vBurst)*(1.+vortex*.65)*garlandFade*(1.+head*1.6);
    // The opening's fades also dim the white core the fragment adds, so hidden points are truly dark.
    vFade=fade*smoothstep(0.,.55,arrive)*(garland>.5 && grow<1.5?smoothstep(treeT-.012,treeT,grow):1.);
    vColor*=vFade;
    vKind=kind;
    vec4 mv=modelViewMatrix*vec4(p,1.);
    float sparkSize=size+vBurst*(1.6+3.*seed*seed)+vortex*(1.8+2.6*seed);
    gl_PointSize=clamp(sparkSize*pixels*35./max(1.,-mv.z)*(1.+audio*.045),1.,94.)*scale;
    gl_Position=projectionMatrix*mv;
  }
`
const pointFragment=`
  varying vec3 vColor;
  varying float vKind;
  varying float vBurst;
  varying float vFade;
  void main(){
    if(vFade<.002)discard;
    vec2 p=gl_PointCoord*2.-1.;
    float r=length(p);
    float core=exp(-r*r*mix(44.,16.,vBurst));
    float halo=exp(-r*r*mix(9.,6.4,vBurst))*(1.-smoothstep(.57,1.,r));
    float glint=exp(-abs(p.x)*36.-abs(p.y)*6.)+exp(-abs(p.y)*41.-abs(p.x)*6.);
    float brightness=halo*(.66+.17*vBurst)+core*.82+glint*vKind*.64;
    // Fade to nothing at the cut-off, so large glows have no visible rim.
    brightness-=.015;
    if(brightness<=0.)discard;
    gl_FragColor=vec4(vColor+core*.67*vFade,brightness);
    #include <colorspace_fragment>
  }
`
export function makePoints(rows, garland=false) {
  const geometry=new T.BufferGeometry()
  for(const [name,size] of [['position',3],['drift',3],['sphere',4],['color',3],['seed',1],['size',1],['kind',1]]) {
    geometry.setAttribute(name,new T.Float32BufferAttribute(rows.flatMap(row=>row[name]??Array(size).fill(0)),size))
  }
  const uniforms={ time:{value:0}, spread:{value:0}, burstRadius:{value:7}, burstCore:{value:7},
    burstCenter:{value:new T.Vector3(0,burstCenterY,0)}, pixels:{value:1}, audio:{value:0}, garland:{value:garland?1:0}, assemble:{value:1},
    gather:{value:1}, settle:{value:SETTLE_OFF}, turn:{value:0}, grow:{value:2}, fade:{value:1}, scale:{value:1} }
  const material=new T.ShaderMaterial({uniforms,vertexShader:pointVertex,fragmentShader:pointFragment,transparent:true,
    blending:T.AdditiveBlending,depthWrite:false,toneMapped:false})
  const points=new T.Points(geometry,material)
  points.frustumCulled=false
  return points
}

// Stardust mix (stardustShares in @tree/config): primary, accent, warm white, pale blue. Upstream was 62:18:12:8.
// primaryBrightness / accentBrightness 0 is the upstream look; higher lifts that colour's dim end, bright end and size.
function particleRows(count, config) {
  const rng=random(4618)
  const burstRng=random(28749)
  const sphereRng=random(51203)
  const tints=[config.primary,config.accent,'#fff2d5','#a6defb'].map(color)
  const shares=stardustShares(config)
  const cuts=[shares.primary, shares.primary+shares.accent, shares.primary+shares.accent+shares.white]
  const glows=[config.primaryBrightness,config.accentBrightness,0,0]
  return Array.from({length:count},()=>{
    const t=Math.pow(rng(),1.36)*.99
    const angle=rng()*TAU, r=widthAt(t)*(.55+rng()*.49)
    const y=startY+height*t+(rng()-.5)*.43
    const x=Math.cos(angle)*r,z=Math.sin(angle)*r
    const p=rng(), bright=rng()
    const index=p<cuts[0]?0:p<cuts[1]?1:p<cuts[2]?2:3
    const glow=glows[index]
    const level=.14+glow*.36+bright*(.58+glow*.32)
    const tint=tints[index].clone().multiplyScalar(level)
    const target=introTarget(burstRng)
    // About 68% form the dense core; the rest scatter ever more sparsely toward the outer shell.
    const ball=sphereRng()<.68?burstTarget(sphereRng):burstTarget(sphereRng,1,1).multiplyScalar(1+Math.pow(sphereRng(),1.7)*1.08)
    const size=.72+bright*bright*(bright>.978?11.4:4.5)
    return {
      position:[x,y,z],drift:[target.x-x,target.y-y,target.z-z],sphere:[ball.x,ball.y,ball.z,1],
      color:tint.toArray(), seed:rng(), size:size*(1+glow*1.1),kind:bright>.989?.62:0,
    }
  })
}

function curveLine(curve, radius, material, segments=96, sides=5) {
  return new T.Mesh(new T.TubeGeometry(curve,segments,radius,sides,false),material)
}

// Garland styles (TreeConfig.decor.garland). warm is upstream.
const GARLANDS={
  warm:{ tube:['#f3ad56','#ffad48'], trim:['#dbad72','#ffd89e'], bulbs:['#ffc774','#ffdf9e','#fff0c6','#ff9295','#83ead7'] },
  candy:{ tube:['#e8473f','#ff3b3b'], trim:['#f4ece4','#fff2ea'], bulbs:['#ff6a63','#fff1e6','#ffffff','#ff9aa0','#8ff0cf'] },
  ice:{ tube:['#c8d8e6','#9fd0ff'], trim:['#9fb7cc','#d8ecff'], bulbs:['#bfe3ff','#e6f4ff','#ffffff','#9ad0ff','#d6c8ff'] },
}
function garland(lite, settings, introDissolve) {
  const group=new T.Group()
  const rng=random(36093)
  const makeCurve=braid=>new T.CatmullRomCurve3(Array.from({length:420},(_,i)=>spiralAt(i/419,braid)))
  const curve=makeCurve(.034)
  const secondary=makeCurve(-.034)
  const gold=new T.MeshStandardMaterial({metalness:.64,roughness:.31,emissiveIntensity:.79})
  const champagne=new T.MeshStandardMaterial({metalness:.67,roughness:.34,emissiveIntensity:.40})
  if(introDissolve){dissolveDuringBurst(gold,introDissolve);dissolveDuringBurst(champagne,introDissolve)}
  const segments=lite?490:720
  const tubes=[curveLine(curve,.019,gold,segments,5),curveLine(secondary,.012,champagne,segments,5)]
  group.add(...tubes)
  // Opening: draw the tubes up to progress p (0..1 along the spiral) and light the bulbs below the same height.
  // TubeGeometry indexes ring by ring (6 indices per side per segment), so a draw range trims it from the bottom.
  function grow(p) {
    const count=p>=1?Infinity:Math.floor(p*segments)*5*6
    for(const tube of tubes)tube.geometry.setDrawRange(0,count)
    points.material.uniforms.grow.value=p>=1?2:SPIRAL_FOOT+SPIRAL_SPAN*p
  }
  const bulbs=[]
  const count=lite?218:326
  const tintOf=i=>{
    const accent=i%11===4 || i%11===8, glint=i%23===0
    return { index:glint?2:accent?(i%2?3:4):i%3===0?1:0, gain:glint?1.78:1.39 }
  }
  for(let i=0;i<count;i++) {
    const progress=i/(count-1)
    const pos=(i%3===0?secondary:curve).getPointAt(progress)
    const accent=i%11===4 || i%11===8
    const glint=i%23===0
    bulbs.push({position:pos.toArray(),drift:[0,0,0],color:[0,0,0],
      seed:rng(),size:glint?21:accent?11.6:8.1+rng()*3.8,kind:glint?.85:accent?.10:0})
  }
  const points=makePoints(bulbs,true)
  group.add(points)
  // garlandAccent: this share of the bulbs (glints excepted) takes tree.accent. The coloured bulbs (the accent
  // positions in tintOf, about 18%) go first, then the plain ones. Ranks are fixed, so raising the share only adds bulbs.
  const follow=Array.from({length:count},(_,i)=>{
    const {index}=tintOf(i), r=rng()
    return index===2?2:index>=3?r*.18:.18+r*.82
  })
  function update({garland:name, accent, garlandAccent, garlandAccentShare}) {
    const look=GARLANDS[name]??GARLANDS.warm
    const own=color(accent)
    gold.color.set(look.tube[0]); gold.emissive.set(look.tube[1])
    champagne.color.set(look.trim[0]); champagne.emissive.set(look.trim[1])
    const colors=look.bulbs.map(color), attribute=points.geometry.getAttribute('color')
    for(let i=0;i<count;i++) {
      const {index,gain}=tintOf(i)
      const follows=garlandAccent && follow[i]<garlandAccentShare
      const c=(follows?own:colors[index]).clone().multiplyScalar(gain)
      attribute.setXYZ(i,c.r,c.g,c.b)
    }
    attribute.needsUpdate=true
  }
  update(settings)
  return { group, points, update, grow }
}

// Toppers (TreeConfig.tree.topper): an outline fanned out from a front and a
// back point, like the upstream star. star is upstream.
const TOPPERS={
  star:{ rim:'#ffb453', highlight:'#fff0bf', body:'#ffd48c', emissive:'#ff9d47', glow:'#ffc77d', lamp:'#ffc179',
    outline:()=>Array.from({length:10},(_,i)=>{
      const a=Math.PI/2+i*TAU/10, r=i%2?.425:.985
      return [Math.cos(a)*r,Math.sin(a)*r,0]
    }) },
  snowflake:{ rim:'#8fcaff', highlight:'#f2fbff', body:'#dff1ff', emissive:'#6fb8ff', glow:'#bfe6ff', lamp:'#bfe2ff',
    outline:()=>{
      const points=[]
      for(let arm=0;arm<6;arm++) {
        const a=Math.PI/2+arm*TAU/6, side=TAU/24
        for(const [r,da] of [[.16,-side*2],[.42,-.07],[.74,-.4],[.6,-.06],[1.04,0],[.6,.06],[.74,.4],[.42,.07]])
          points.push([Math.cos(a+da)*r,Math.sin(a+da)*r,0])
      }
      return points
    } },
  heart:{ rim:'#ff6f86', highlight:'#ffe3e8', body:'#ffb0bc', emissive:'#ff4f6c', glow:'#ffa8b6', lamp:'#ff9fb0',
    outline:()=>Array.from({length:28},(_,i)=>{
      const t=i/28*TAU
      const x=16*Math.pow(Math.sin(t),3), y=13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t)
      return [x/17,(y+2)/17,0]
    }) },
}
const tipY=startY+height
const topperY=tipY+.57
// A larger topper keeps standing on the tip instead of sinking into the tree.
const topperRest=size=>tipY+(topperY-tipY)*size
// The glow grows slower than the topper, or it would swallow a large one.
const glowScale=size=>Math.pow(size,.6)
// Highest point of a topper at rest, for the portrait framing (scene.js); the orbit rings reach further than the rest.
export function topperCenter({topperSize}) { return topperRest(topperSize) }
export function topperTop({topper,topperSize}) { return tipY+(topper==='orbit'?1.9:1.5)*topperSize }

// Opening sketch of a topper: its outline points light up one by one (lit 0..1), then a line traces
// from point to point around the outline (trace 0..1). fade dims both as the solid topper takes over.
const sketchVertex=`
  uniform float lit; uniform float pixels; uniform float time; uniform float dotScale;
  attribute float order;
  varying float vAlpha; varying float vFlare;
  void main(){
    float on=smoothstep(order*.82,order*.82+.18,lit);
    vFlare=on*(1.-on)*4.;
    vAlpha=on;
    vec4 mv=modelViewMatrix*vec4(position,1.);
    float twinkle=.88+.12*sin(time*3.1+order*23.);
    gl_PointSize=clamp((14.+vFlare*22.)*dotScale*twinkle*pixels*35./max(1.,-mv.z),1.,90.);
    gl_Position=projectionMatrix*mv;
  }
`
const sketchFragment=`
  uniform vec3 tint; uniform float fade;
  varying float vAlpha; varying float vFlare;
  void main(){
    vec2 p=gl_PointCoord*2.-1.;
    float r=length(p);
    float core=exp(-r*r*30.);
    float halo=exp(-r*r*7.)*(1.-smoothstep(.6,1.,r));
    float glint=exp(-abs(p.x)*30.-abs(p.y)*5.)+exp(-abs(p.y)*30.-abs(p.x)*5.);
    float a=(core*.9+halo*.5+glint*.35*(.4+vFlare))*vAlpha*fade;
    if(a<.01)discard;
    gl_FragColor=vec4(tint*(1.+core*.8+vFlare*.6),a);
    #include <colorspace_fragment>
  }
`
// dotScale: size of the key points. points: the key points, when the line follows a finer outline than they mark. comet: a spark leads the line.
function topperSketch({outline,points:keys=outline,dotScale=1,comet=false}, tint) {
  const group=new T.Group()
  const n=outline.length, k=keys.length
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(keys.flat(),3))
  geometry.setAttribute('order',new T.Float32BufferAttribute(keys.map((_,i)=>i/Math.max(1,k-1)),1))
  const pointMaterial=new T.ShaderMaterial({ uniforms:{lit:{value:0},dotScale:{value:dotScale},pixels:{value:1},time:{value:0},fade:{value:1},tint:{value:tint.clone()}},
    vertexShader:sketchVertex, fragmentShader:sketchFragment, transparent:true, blending:T.AdditiveBlending, depthWrite:false, toneMapped:false })
  const points=new T.Points(geometry,pointMaterial)
  points.frustumCulled=false
  const path=new T.CurvePath()
  for(let i=0;i<n;i++)path.add(new T.LineCurve3(new T.Vector3(...outline[i]),new T.Vector3(...outline[(i+1)%n])))
  const perEdge=Math.max(4,Math.round(240/n)), segments=perEdge*n
  const lineMaterial=new T.MeshBasicMaterial({color:tint.clone().multiplyScalar(.9),transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false})
  const line=new T.Mesh(new T.TubeGeometry(path,segments,.016,4,false),lineMaterial)
  line.frustumCulled=false
  group.add(line,points)
  const head=comet?makePoints([{position:[0,0,0],color:tint.toArray(),seed:.2,size:30,kind:.9}]):null
  if(head)group.add(head)
  return {
    group,
    frame({lit,trace,fade,time,pixels}) {
      group.visible=fade>.001 && lit>0
      if(!group.visible)return
      const u=pointMaterial.uniforms
      u.lit.value=lit;u.fade.value=fade;u.time.value=time;u.pixels.value=pixels
      line.geometry.setDrawRange(0,Math.floor(trace*segments)*4*6)
      lineMaterial.opacity=fade
      if(head) {
        head.visible=trace>0 && trace<1
        path.getPointAt(trace,head.position)
        const h=head.material.uniforms
        h.time.value=time;h.pixels.value=pixels
        h.fade.value=fade*T.MathUtils.smoothstep(trace,0,.08)*(1-T.MathUtils.smoothstep(trace,.9,1))
      }
    },
  }
}

// The orbit topper: a bright core inside three turning rings. Same interface as star().
const ORBIT_RINGS=[[1.15,-.5,.9],[.95,.9,.2],[.8,.3,-1.1]] // radius, tilt x, tilt z
function orbit() {
  const group=new T.Group(), mesh=new T.Group()
  group.position.y=topperY
  const glow=makePoints([
    {position:[0,0,0],drift:[0,0,0],color:color('#f4f8ff').multiplyScalar(1.3).toArray(),seed:.3,size:120,kind:.85},
    {position:[0,0,0],drift:[0,0,0],color:color('#9fc8ff').multiplyScalar(.5).toArray(),seed:.7,size:200,kind:0},
  ])
  const material=new T.MeshBasicMaterial({color:'#d6e6ff',transparent:true,opacity:.85,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false})
  const rings=ORBIT_RINGS.map(([r,tiltX,tiltZ])=>{
    const ring=new T.Mesh(new T.TorusGeometry(r,.014,6,96).rotateX(Math.PI/2),material)
    ring.rotation.set(tiltX,0,tiltZ)
    mesh.add(ring)
    return ring
  })
  const lamp=new T.PointLight('#cfe0ff',10,12,2)
  group.add(mesh,glow,lamp)
  // The opening sketches every ring in place, one shortly after another and in alternating directions.
  const circle=(r,n,turn,start)=>Array.from({length:n},(_,i)=>{const a=start+turn*i*TAU/n;return [Math.cos(a)*r,0,Math.sin(a)*r]})
  const sketches=ORBIT_RINGS.map(([r],i)=>{
    const turn=i%2?-1:1, start=i*TAU/3
    return { parent:rings[i], outline:circle(r,72,turn,start), points:circle(r,12,turn,start), dotScale:.78, comet:true, delay:i*.2, length:.6 }
  })
  return { group,glow,lamp,sketches,tint:color('#d6e6ff').multiplyScalar(1.3),sketch:null,
    // The rings turn at a steady pace from the first frame, so nothing has to start moving mid-opening.
    pose(time) { rings.forEach((ring,i)=>{ring.rotation.y=time*(.6+i*.25)*(i%2?-1:1)}) },
    setBody(amount) {
      material.visible=amount>.001
      material.opacity=.85*amount
      // The core flares a little as it lights up, then settles.
      glow.material.uniforms.fade.value=amount*(1+.6*Math.sin(amount*Math.PI))
    },
  }
}

function makeTopper(type, introDissolve) { return type==='orbit'?orbit():star(type,introDissolve) }

// sketches: outlines the opening draws, each on its parent; delay and length place it within the shared phase.
// pose: turn the topper; sway 0..1 weights a star's swing (0 faces the camera). setBody 0..1 fades the solid topper in
// for the opening; 1 is its normal state.
function star(type='star', introDissolve) {
  const look=TOPPERS[type]??TOPPERS.star
  const group=new T.Group()
  group.position.y=topperY
  const geom=new T.BufferGeometry()
  const vertices=[], colors=[]
  const rim=color(look.rim).multiplyScalar(1.52), highlight=color(look.highlight).multiplyScalar(2.8)
  const center=[0,0,.29], back=[0,0,-.29]
  const tips=look.outline(), n=tips.length
  for(let i=0;i<n;i++) {
    const a=tips[i], b=tips[(i+1)%n]
    vertices.push(...center,...a,...b,...back,...b,...a)
    const face=i%2?rim:highlight
    colors.push(...face.toArray(),...highlight.toArray(),...rim.toArray(),
      ...face.toArray(),...rim.toArray(),...highlight.toArray())
  }
  geom.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geom.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geom.computeVertexNormals()
  // transparent so the opening can fade it in (opacity stays 1 otherwise).
  const material=new T.MeshStandardMaterial({color:look.body,vertexColors:true,emissive:look.emissive,emissiveIntensity:.87,
    metalness:.45,roughness:.24,side:T.DoubleSide,transparent:true})
  if(introDissolve)dissolveDuringBurst(material,introDissolve)
  const mesh=new T.Mesh(geom,material)
  const glow=makePoints([{position:[0,0,.05],drift:[0,0,0],color:color(look.glow).multiplyScalar(.86).toArray(),seed:.4,size:104,kind:.74}])
  const lamp=new T.PointLight(look.lamp,13,12,2)
  group.add(mesh,glow,lamp)
  // The opening's sketch (topperSketch) is built on demand and removed once the opening ends.
  return { group,glow,lamp,sketches:[{parent:mesh,outline:tips,delay:0,length:1}],tint:color(look.highlight).multiplyScalar(1.6),sketch:null,
    pose(time,sway) {
      mesh.rotation.y=Math.sin(time*.54)*.7*sway
      mesh.rotation.z=Math.sin(time*.61)*.085*sway
    },
    setBody(amount) {
      material.visible=amount>.001
      material.opacity=amount
      material.depthWrite=amount>=1
      material.emissiveIntensity=.87*amount
      glow.material.uniforms.fade.value=amount
    },
  }
}

function seedInstances(geometry, material, capacity) {
  const mesh=new T.InstancedMesh(geometry,material,capacity)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false
  return mesh
}

function place(mesh, i, x,y,z,sx,sy,sz, ax=0,ay=0,az=0) {
  dummy.position.set(x,y,z)
  dummy.rotation.set(ax,ay,az)
  dummy.scale.set(sx,sy,sz)
  dummy.updateMatrix()
  mesh.setMatrixAt(i,dummy.matrix)
}

// intro: the upstream scatter point the intro vortex swirls in from. ball: an offset in the burst ball's
// middle layer (0.30-0.86 of the core), so baubles and boxes sit inside the stardust ball.
function ornamentMotion(home, rng, ballRng, lift) {
  const intro=introTarget(rng)
  intro.y=Math.max(startY+.3,intro.y)
  const axis=new T.Vector3(rng()-.5,rng()-.5,rng()-.5).normalize()
  return {home,intro,ball:burstTarget(ballRng,.3,.86),axis,spin:(.55+rng()*1.9)*(rng()<.5?-1:1),lift,pass:spiralPass(home)}
}

function animateOrnaments(parts, motion) {
  const matrices=parts.map(([mesh,stride=1])=>({mesh,stride,home:mesh.instanceMatrix.array.slice()}))
  const transform=new T.Matrix4(), component=new T.Matrix4()
  const position=new T.Vector3(), translatedOrigin=new T.Vector3(), rotation=new T.Quaternion()
  let lastSpread=0, lastCore=1, lastCount=0, lastVortex=0, lastGather=1, lastSettle=SETTLE_OFF, lastTurn=0
  const target=new T.Vector3(), burstPoint=new T.Vector3(), away=new T.Vector3(), scale=new T.Vector3()
  // core: the burst ball's core radius from scene.js. The intro vortex keeps the upstream scatter targets
  // (scaled 1.25); the burst goes to the ball. If both run at once the target blends by their weights.
  // gather / settle: the opening (scene.js), as in the stardust shader. gather 0..1 flies each piece in from
  // far outside the ball, growing as it comes; settle sends each home after the topper passed it.
  // turn: radians the ball still has to turn.
  return (count,spread,core,vortex=0,gather=1,settle=SETTLE_OFF,turn=0)=>{
    if(spread===lastSpread && core===lastCore && count===lastCount && vortex===lastVortex
      && gather===lastGather && settle===lastSettle && turn===lastTurn)return
    if(spread===0 && vortex===0) {
      if(lastSpread!==0 || lastVortex!==0)for(const {mesh,home} of matrices) {
        mesh.instanceMatrix.array.set(home)
        mesh.instanceMatrix.needsUpdate=true
      }
    } else {
      const introShare=vortex/(spread+vortex)
      for(let i=0;i<count;i++) {
        const {home,intro,ball,axis,spin,lift,pass}=motion[i]
        let local=spread, size=1
        if(settle>-1) local=spread*(1-T.MathUtils.smoothstep(homeAt(settle,pass),0,1))
        const amount=Math.min(1,local+vortex)
        const rise=Math.sin(local*Math.PI)
        burstPoint.copy(ball).multiplyScalar(core)
        burstPoint.y=Math.max(startY+.3,burstCenterY+burstPoint.y)
        target.set(intro.x*1.25,intro.y,intro.z*1.25).lerp(burstPoint,1-introShare)
        position.set(
          T.MathUtils.lerp(home.x,target.x,amount),
          T.MathUtils.lerp(home.y,target.y,amount)+rise*lift,
          T.MathUtils.lerp(home.z,target.z,amount),
        )
        if(gather<1) {
          const delay=(pass*.6+(i*.6180339)%1*.4)*.5
          const arrive=T.MathUtils.clamp((gather-delay)/.5,0,1), ease=1-Math.pow(1-arrive,3)
          away.copy(intro).setY(0)
          if(away.lengthSq()<1e-6)away.set(1,0,0)
          away.normalize().multiplyScalar(core*2.6+8).add(burstPoint).setY(burstPoint.y+(intro.y-burstCenterY)*.6)
          position.lerp(away,1-ease)
          size=Math.max(.001,ease)
        }
        if(turn!==0) position.applyAxisAngle(up,-turn*local)
        if(vortex>0) {
          const dist=Math.hypot(position.x,position.z)
          const swirl=vortex*(9.5+14/(1.5+dist*.35))
          const cs=Math.cos(swirl), sn=Math.sin(swirl)
          const rx=position.x*cs-position.z*sn
          const rz=position.x*sn+position.z*cs
          position.x=rx
          position.z=rz
        }
        rotation.setFromAxisAngle(axis,spin*amount)
        translatedOrigin.copy(home).multiplyScalar(size).applyQuaternion(rotation)
        transform.makeRotationFromQuaternion(rotation).scale(scale.setScalar(size)).setPosition(position.sub(translatedOrigin))
        for(const {mesh,stride,home:rest} of matrices) {
          for(let part=0;part<stride;part++) {
            const instance=i*stride+part
            component.fromArray(rest,instance*16).premultiply(transform)
            mesh.setMatrixAt(instance,component)
          }
        }
      }
      for(const {mesh} of matrices)mesh.instanceMatrix.needsUpdate=true
    }
    lastSpread=spread
    lastCore=core
    lastCount=count
    lastVortex=vortex
    lastGather=gather
    lastSettle=settle
    lastTurn=turn
  }
}

// Each gift box is built from a small cloud of stardust that gathers into its volume while the tree assembles
// (gather), then fades as the solid gift materializes out of it (reveal). A face-biased spread reads as a box.
const BOX_DUST_PER = 16
const boxDustVertex = `
  uniform float gather, reveal, time, pixels, shown;
  attribute vec3 start;
  attribute vec3 target;
  attribute vec3 tint;
  attribute float seed, delay;
  varying vec3 vColor;
  varying float vLight;
  void main(){
    float s=seed*6.283185;
    float g=clamp((gather-delay*.45)/.55,0.,1.);
    g=g*g*(3.-2.*g);
    vec3 drift=start+vec3(sin(time*.6+s),cos(time*.5+s*1.3),sin(time*.55+s*.7))*.16*(1.-g);
    vec3 p=mix(drift,target,g);
    float r=clamp((reveal-delay*.35)/.5,0.,1.);
    float wave=.5+.5*sin(time*(1.2+seed*3.)+s);
    vColor=tint*(.7+.55*wave);
    vLight=shown*smoothstep(0.,.4,g)*(1.-smoothstep(.15,1.,r));
    vec4 mv=modelViewMatrix*vec4(p,1.);
    float sz=mix(2.0,3.3,g)*(1.-r*.5);
    gl_PointSize=clamp(sz*pixels*34./max(1.,-mv.z),1.,42.);
    gl_Position=projectionMatrix*mv;
  }
`
const boxDustFragment = `
  varying vec3 vColor;
  varying float vLight;
  void main(){
    if(vLight<.002)discard;
    float d=length(gl_PointCoord*2.-1.);
    float core=exp(-d*d*16.);
    float light=exp(-d*d*4.5)*.6+core*.7-.006;
    if(light<=0.)discard;
    gl_FragColor=vec4(vColor*(1.+core*.5),light*vLight);
    #include <colorspace_fragment>
  }
`
/** boxShape: per box { bx,by,bz,size,tall,rot } in tree-local space. Dust lives in the boxes group with them. */
function makeBoxDust(boxShape) {
  const rng=random(51973)
  const cap=boxShape.length
  const n=cap*BOX_DUST_PER
  const start=new Float32Array(n*3), target=new Float32Array(n*3), tint=new Float32Array(n*3)
  const seed=new Float32Array(n), delay=new Float32Array(n)
  const dir=new T.Vector3()
  for(let i=0;i<cap;i++){
    const {bx,by,bz,size,tall,rot}=boxShape[i]
    const cr=Math.cos(rot), sr=Math.sin(rot)
    for(let p=0;p<BOX_DUST_PER;p++){
      const j=i*BOX_DUST_PER+p
      let u=rng()-.5, v=rng()-.5, w=rng()-.5
      const face=Math.floor(rng()*3), snap=rng()<.5?-.5:.5 // bias one coord to a face, so the cloud reads as a box
      if(face===0)u=snap; else if(face===1)v=snap; else w=snap
      const lx=u*size, ly=v*tall, lz=w*size
      const tx=bx+lx*cr-lz*sr, ty=by+ly, tz=bz+lx*sr+lz*cr
      target[j*3]=tx; target[j*3+1]=ty; target[j*3+2]=tz
      // drift anchor: a loose puff around the gift, so the dust condenses in place instead of flying in from afar
      dir.set(rng()-.5,rng()-.5,rng()-.5).normalize()
      const reach=size*1.3+.5+rng()*.6
      start[j*3]=tx+dir.x*reach
      start[j*3+1]=Math.max(startY-.2,ty+dir.y*reach*.8)
      start[j*3+2]=tz+dir.z*reach
      seed[j]=rng()
      delay[j]=rng()
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('start',new T.Float32BufferAttribute(start,3))
  geometry.setAttribute('target',new T.Float32BufferAttribute(target,3))
  geometry.setAttribute('tint',new T.Float32BufferAttribute(tint,3))
  geometry.setAttribute('seed',new T.Float32BufferAttribute(seed,1))
  geometry.setAttribute('delay',new T.Float32BufferAttribute(delay,1))
  geometry.setDrawRange(0,0)
  const uniforms={gather:{value:1},reveal:{value:1},time:{value:0},pixels:{value:1},shown:{value:1}}
  const material=new T.ShaderMaterial({uniforms,vertexShader:boxDustVertex,fragmentShader:boxDustFragment,
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false})
  const points=new T.Points(geometry,material)
  points.frustumCulled=false
  points.visible=false
  const tintAttr=geometry.getAttribute('tint')
  return {
    points,
    /** Tints each gift's dust like its wrap and draws only the active gifts. */
    recolor(boxRows, count, red, green, pearl) {
      for(let i=0;i<cap;i++){
        const k=boxRows[i], hex=k>.86?pearl:k>.49?green:red
        for(let p=0;p<BOX_DUST_PER;p++){const j=i*BOX_DUST_PER+p; tintAttr.setXYZ(j,hex.r,hex.g,hex.b)}
      }
      tintAttr.needsUpdate=true
      geometry.setDrawRange(0,count*BOX_DUST_PER)
    },
    frame(state){ for(const k in state)uniforms[k].value=state[k] },
    dispose(){ geometry.dispose(); material.dispose() },
  }
}

function decorations(lite) {
  const rng=random(69917)
  const burstRng=random(86147)
  const ballRng=random(40733)
  const boxes=new T.Group(), baubles=new T.Group()
  const ballMaterial=new T.MeshPhysicalMaterial({metalness:.74,roughness:.22,clearcoat:.8,clearcoatRoughness:.13,envMapIntensity:1.25})
  const metal=new T.MeshStandardMaterial({color:'#f7bb64',metalness:.79,roughness:.29,envMapIntensity:1.22})
  const wrap=new T.MeshStandardMaterial({roughness:.48,metalness:.37,envMapIntensity:.95})
  const ribbon=new T.MeshStandardMaterial({roughness:.34,metalness:.52,envMapIntensity:1.15})
  // The gift meshes materialize out of their own stardust: the noise dissolve carves them in as the dust fades.
  const boxDissolve={value:0}
  dissolveDuringBurst(wrap,boxDissolve)
  dissolveDuringBurst(ribbon,boxDissolve)
  const caps=seedInstances(new T.CylinderGeometry(.49,.55,.38,9),metal,600)
  const balls=seedInstances(new T.SphereGeometry(1,lite?9:14,lite?7:10),ballMaterial,600)
  const bands=seedInstances(new T.TorusGeometry(1.005,.026,5,14),metal,600)
  const packageWrap=seedInstances(new T.BoxGeometry(1,1,1),wrap,600)
  const ribbonA=seedInstances(new T.BoxGeometry(1,1,1),ribbon,600)
  const ribbonB=seedInstances(new T.BoxGeometry(1,1,1),ribbon,600)
  const knots=seedInstances(new T.TorusGeometry(.26,.085,6,10),ribbon,1200)
  const ballRows=[], boxRows=[], ballMotion=[], boxMotion=[], boxShape=[]
  for(let i=0;i<600;i++) {
    const k=.112+Math.pow(rng(),1.14)*.79, a=rng()*TAU
    const r=widthAt(k)*(.86+rng()*.16), s=(i<30?.17:.08)+Math.pow(rng(),1.7)*(i<30?.20:.16)
    const [x,y,z]=[Math.cos(a)*r,startY+height*k,Math.sin(a)*r]
    place(balls,i,x,y,z,s,s*(.92+rng()*.15),s)
    place(caps,i,x,y+s*.97,z,s,s,s)
    place(bands,i,x,y,z,s,s,s,Math.PI*.5,0,rng()*.25)
    ballRows.push(rng())
    ballMotion.push(ornamentMotion(new T.Vector3(x,y,z),burstRng,ballRng,.53))
    const crowd=i%9
    const angle=crowd*TAU/9+(rng()-.5)*(.45+(i%4)*.045)
    const dist=3.4+Math.pow(rng(),.73)*(2.75+(crowd%3)*.49)
    const bx=Math.cos(angle)*dist, bz=Math.sin(angle)*dist
    const size=i<26?.45+rng()*.72:.12+rng()*.36
    const tall=size*(.47+rng()*.62), by=startY-.41+tall*.5+(i%27===0 && i>12?.29:0)
    const rot=rng()*TAU
    place(packageWrap,i,bx,by,bz,size,tall,size,0,rot)
    place(ribbonA,i,bx,by,bz,size*.17,tall*1.017,size*1.014,0,rot)
    place(ribbonB,i,bx,by,bz,size*1.014,tall*1.019,size*.14,0,rot)
    for(let n=0;n<2;n++){
      const sgn=n?1:-1
      place(knots,i*2+n,bx+Math.cos(rot)*sgn*size*.13,by+tall*.57,
        bz-Math.sin(rot)*sgn*size*.13,size*.66,size*.44,size*.6,Math.PI*.44,0,sgn*.26)
    }
    boxRows.push(rng())
    boxMotion.push(ornamentMotion(new T.Vector3(bx,by,bz),burstRng,ballRng,1.8))
    boxShape.push({bx,by,bz,size,tall,rot})
  }
  boxes.add(packageWrap,ribbonA,ribbonB,knots)
  const dust=lite?null:makeBoxDust(boxShape)
  if(dust)boxes.add(dust.points)
  baubles.add(balls,caps,bands)
  const animateBalls=animateOrnaments([[balls],[caps],[bands]],ballMotion)
  const animateBoxes=animateOrnaments([[packageWrap],[ribbonA],[ribbonB],[knots,2]],boxMotion)
  function update(config) {
    const gold=color(config.bellColor), cranberry=color('#a22642'), ivory=color('#edf0d7'), glass=color('#387e84')
    const red=color(config.box1), green=color(config.box2), honey=color('#f6c979'), pearl=color('#e5eee0')
    for(let i=0;i<config.bells;i++){
      const k=ballRows[i]
      balls.setColorAt(i,k<.42?gold:k<.68?cranberry:k<.84?ivory:glass)
    }
    for(let i=0;i<config.boxes;i++){
      const k=boxRows[i], tint=k>.86?pearl:k>.49?green:red
      packageWrap.setColorAt(i,tint)
      ribbonA.setColorAt(i,k>.86?red:honey)
      ribbonB.setColorAt(i,k>.86?red:honey)
      knots.setColorAt(i*2,k>.86?red:honey)
      knots.setColorAt(i*2+1,k>.86?red:honey)
    }
    balls.count=caps.count=config.bells
    bands.count=config.bells
    packageWrap.count=ribbonA.count=ribbonB.count=config.boxes
    knots.count=config.boxes*2
    for(const mesh of [balls,packageWrap,ribbonA,ribbonB,knots]) if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
    dust?.recolor(boxRows,config.boxes,red,green,pearl)
  }
  const frameBaubles=(spread,core,vortex=0,gather=1,settle=SETTLE_OFF,turn=0)=>animateBalls(balls.count,spread,core,vortex,gather,settle,turn)
  const frameBoxes=(spread,core,vortex=0,gather=1,settle=SETTLE_OFF,turn=0)=>animateBoxes(packageWrap.count,spread,core,vortex,gather,settle,turn)
  return { boxes, baubles, dust, boxDissolve, update, frameBaubles, frameBoxes,
    frame(spread,core,vortex=0,gather=1,settle=SETTLE_OFF,turn=0) {
      frameBaubles(spread,core,vortex,gather,settle,turn)
      frameBoxes(spread,core,vortex,gather,settle,turn)
    } }
}

// TreeConfig.tree.rotate.speed 0..1 → rad/s, 0.03 (about 3.5 min a turn) to 0.48 (13 s); 0.5 is upstream's 0.12.
// Settings that rebuild the stardust, classic or galaxy strands.
const STARDUST_KEYS=['particles','strands','primary','accent','primaryEnabled','primaryBrightness','accentEnabled','accentBrightness','colorMix']
const spinRate=speed=>.03*Math.pow(2,speed*4)

export function makeTree(lite, config) {
  const tree=new T.Group(), body=new T.Group()
  // needles 'none' keeps the last geometry, hidden.
  let branch=needleGeometry(lite,config.needles), builtNeedles=config.needles
  const needleMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.88,side:T.DoubleSide,envMapIntensity:.72})
  const wood=new T.MeshStandardMaterial({color:'#433327',roughness:.93})
  const branchWood=wood.clone()
  const dissolve={value:0}, introDissolve={value:0}
  dissolveDuringBurst(needleMaterial,dissolve)
  dissolveDuringBurst(branchWood,dissolve)
  // The trunk has its own dissolve: it fades with the intro, and in 星光漂浮 (floating) with the foliage.
  const trunkDissolve={value:0}
  dissolveDuringBurst(wood,trunkDissolve)
  const foliage=new T.Group()
  const branchMesh=new T.Mesh(branch.branches,branchWood), needleMesh=new T.Mesh(branch.needles,needleMaterial)
  foliage.add(branchMesh,needleMesh)
  const trunk=new T.Mesh(new T.CylinderGeometry(.13,.28,2.55,9),wood)
  trunk.position.y=startY+.68
  body.add(trunk,foliage)
  const bulbs=garland(lite,config,introDissolve), jewelry=decorations(lite)
  let topper=makeTopper(config.topper,introDissolve)
  body.add(bulbs.group,topper.group,jewelry.baubles,jewelry.boxes)
  tree.add(body)
  let particles, previous, galaxy=null
  // The visible stardust: 鎏金星河 swaps the classic particles for its strands (galaxy.js); all else is shared.
  const dust=()=>galaxy?galaxy.dust:[particles]
  const hasNeedles=()=>previous.needles!=='none', hasGarland=()=>previous.garland!=='none'
  function update(settings) {
    if(settings.style==='galaxy') {
      if(!galaxy || ['style',...STARDUST_KEYS].some(key=>previous[key]!==settings[key])) {
        if(galaxy){tree.remove(galaxy.group);galaxy.dispose()}
        galaxy=makeGalaxy(lite,settings,{makePoints,introTarget,burstTarget,widthAt,startY,height})
        tree.add(galaxy.group)
      }
    } else if(galaxy) {
      tree.remove(galaxy.group);galaxy.dispose();galaxy=null
    }
    if(!previous || STARDUST_KEYS.some(key=>previous[key]!==settings[key])) {
      if(particles) {tree.remove(particles);particles.geometry.dispose();particles.material.dispose()}
      particles=makePoints(particleRows(settings.particles,settings))
      tree.add(particles)
    }
    if(!previous || ['boxes','bells','box1','box2','bellColor'].some(key=>previous[key]!==settings[key])) jewelry.update(settings)
    if(settings.needles!=='none' && builtNeedles!==settings.needles) {
      builtNeedles=settings.needles
      const old=branch
      branch=needleGeometry(lite,settings.needles)
      branchMesh.geometry=branch.branches
      needleMesh.geometry=branch.needles
      old.branches.dispose(); old.needles.dispose()
    }
    if(previous && ['garland','accent','garlandAccent','garlandAccentShare'].some(key=>previous[key]!==settings[key])) bulbs.update(settings)
    if(previous && previous.topper!==settings.topper) {
      body.remove(topper.group)
      topper.group.traverse(object=>{object.geometry?.dispose();object.material?.dispose()})
      topper=makeTopper(settings.topper,introDissolve)
      body.add(topper.group)
    }
    particles.visible=!galaxy
    previous={...settings}
  }
  // Opening (scene.js): o = openingAt(). The stardust and ornaments stay away (spread 1) until settle sends them home.
  let wasOpening=false
  const landing=new T.Vector3()
  const dropPath=makeDrop()
  function openingFrame({time,burstRadius,burstCore,audio,pixels,reduce,topperZoom},o) {
    wasOpening=true
    introDissolve.value=0
    dissolve.value=trunkDissolve.value=1-o.reveal
    trunk.visible=foliage.visible=hasNeedles() && o.reveal>0
    const crownWidth=1+.21*dissolve.value
    foliage.scale.set(crownWidth,1,crownWidth)
    bulbs.group.visible=hasGarland() && o.climb>0
    bulbs.grow(o.climb)
    jewelry.baubles.visible=o.gather>0
    jewelry.baubles.scale.setScalar(1)
    jewelry.frameBaubles(1,burstCore,0,o.gather,o.settle,o.turn)
    // The gifts stay at the foot and build out of their own stardust (settle gathers it), then the noise dissolve
    // carves the solid gifts in as the dust fades (reveal).
    jewelry.boxes.scale.setScalar(1)
    jewelry.frameBoxes(0,burstCore)
    // The group stays visible so its dust renders; the dissolve alone hides the solid gifts until they materialize.
    jewelry.boxes.visible=o.gather>0
    jewelry.boxDissolve.value=1-T.MathUtils.smoothstep(o.reveal,0,.85)
    if(jewelry.dust) {
      jewelry.dust.points.visible=o.gather>0 && o.reveal<.999
      jewelry.dust.frame({gather:T.MathUtils.clamp(o.settle,0,1),reveal:o.reveal,time,pixels,shown:1})
    }
    // The topper drops from its close-up to the foot of the spiral, flies up it and lands on the tip.
    topper.group.visible=o.points>0
    // The drop itself ends at speed; the shrinking and the sway ease out.
    const dropped=T.MathUtils.smoothstep(o.drop,0,1)
    const size=T.MathUtils.lerp(CLIMB_SIZE*topperZoom,previous.topperSize,o.finish)
    topper.group.position.copy(o.climb>0?spiralAt(o.climb):dropPath.getPoint(o.drop))
      .lerp(landing.set(0,topperRest(size),0),T.MathUtils.smoothstep(o.climb,.86,1))
    // Face the camera while the outline is drawn; the usual sway eases in with the drop.
    topper.pose(reduce?0:time,dropped)
    topper.group.scale.setScalar(T.MathUtils.lerp(CLOSE_UP,size,dropped)*(1+audio*.19))
    topper.glow.material.uniforms.scale.value=glowScale(T.MathUtils.lerp(1,size,dropped))
    topper.setBody(o.body)
    topper.lamp.intensity=(3+audio*12)*o.body
    if(!topper.sketch && o.sketch>0) {
      topper.sketch=topper.sketches.map(part=>{
        const sketch=topperSketch(part,topper.tint)
        part.parent.add(sketch.group)
        return {...part,...sketch}
      })
    }
    for(const part of topper.sketch??[]) {
      const local=x=>T.MathUtils.clamp((x-part.delay)/part.length,0,1)
      // Staggered parts ease in and out of their line; a single outline keeps its steady pace.
      const trace=local(o.trace)
      part.frame({lit:local(o.points),trace:part.comet?T.MathUtils.smoothstep(trace,0,1):trace,fade:o.sketch,time,pixels})
    }
    for(const points of [...dust(),bulbs.points,topper.glow]) {
      const u=points.material.uniforms
      u.time.value=time;u.pixels.value=pixels;u.audio.value=audio;u.assemble.value=1
    }
    for(const points of dust()) {
      const u=points.material.uniforms
      u.spread.value=1;u.burstRadius.value=burstRadius;u.burstCore.value=burstCore
      u.gather.value=o.gather;u.settle.value=o.settle;u.turn.value=o.turn
    }
  }
  function resetOpening() {
    if(!wasOpening)return
    wasOpening=false
    jewelry.boxDissolve.value=0
    if(jewelry.dust)jewelry.dust.points.visible=false
    topper.group.position.set(0,0,0)
    bulbs.grow(1)
    topper.setBody(1)
    if(topper.sketch) {
      for(const {parent,group} of topper.sketch) {
        parent.remove(group)
        group.traverse(object=>{object.geometry?.dispose();object.material?.dispose()})
      }
      topper.sketch=null
    }
    for(const points of new Set([particles,...dust()])) {
      const u=points.material.uniforms
      u.gather.value=1;u.settle.value=SETTLE_OFF;u.turn.value=0
    }
  }
  update(config)
  return {
    root:tree, update,
    frame({time,dt,spread,burstRadius=7,burstCore=burstRadius,floating,audio,pixels,reduce,assemble=1,opening=null,topperZoom=1}) {
      // Auto-rotation only; dragging and the open-hand spin turn the camera / root in scene.js either way.
      if(!reduce && previous.rotate) tree.rotation.y+=dt*spinRate(previous.rotateSpeed)
      galaxy?.burst(opening?1-Math.max(0,opening.settle):spread)
      galaxy?.frame({time,dt,audio,pixels,turn:!reduce && previous.rotate,assemble,reveal:opening?opening.world:1})
      if(opening) {
        openingFrame({time,burstRadius,burstCore,audio,pixels,reduce,topperZoom},opening)
        return
      }
      resetOpening()
      const particleT=T.MathUtils.clamp(assemble/.72,0,1)
      const vortex=Math.pow(1-particleT,1.5)
      const bodyReveal=T.MathUtils.smoothstep(assemble,.66,1)
      const ornamentIn=T.MathUtils.smoothstep(assemble,0,.16)
      introDissolve.value=1-bodyReveal
      dissolve.value=Math.max(T.MathUtils.smoothstep(spread,.04,.61),1-bodyReveal)
      trunkDissolve.value=Math.max(T.MathUtils.smoothstep(floating,.04,.61),1-bodyReveal)
      trunk.visible=hasNeedles() && trunkDissolve.value<1
      bulbs.group.visible=hasGarland() && introDissolve.value<1
      foliage.visible=hasNeedles() && dissolve.value<1
      const crownWidth=1+.21*dissolve.value
      foliage.scale.set(crownWidth,1,crownWidth)
      jewelry.baubles.visible=ornamentIn>.01
      jewelry.boxes.visible=ornamentIn>.01
      jewelry.baubles.scale.setScalar(Math.max(.001,ornamentIn))
      jewelry.boxes.scale.setScalar(Math.max(.001,ornamentIn))
      jewelry.frame(spread,burstCore,vortex)
      topper.group.visible=bodyReveal>.01
      topper.group.position.y=topperHeight(topperRest(previous.topperSize),spread)
      topper.pose(reduce?0:time,1)
      topper.group.scale.setScalar(Math.max(.001,previous.topperSize*(1+audio*.19)*bodyReveal))
      topper.glow.material.uniforms.scale.value=glowScale(previous.topperSize)
      topper.lamp.intensity=(3+audio*12)*bodyReveal
      for(const points of [...dust(),bulbs.points,topper.glow]) {
        const u=points.material.uniforms
        u.time.value=time;u.pixels.value=pixels;u.audio.value=audio;u.assemble.value=assemble
      }
      for(const points of dust()) {
        const u=points.material.uniforms
        u.spread.value=spread;u.burstRadius.value=burstRadius;u.burstCore.value=burstCore
      }
    },
  }
}

export { startY, burstCenterY }
