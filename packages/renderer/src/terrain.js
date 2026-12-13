import { random } from './random'

// Terrain is painted into a canvas that sits behind the 3D scene (see sky.js).
// Each terrain type is a painter; all of them share the snowfield in front.
//
// Palette roles (TreeConfig.terrain.palette):
//   0 far ridge · 1 middle ridge · 2 near ridge · 3 snow caps · 4 pines
//   5 snowfield · 6 deep shadow · 7 window lights (town)
// Secondary shades are derived from these by the same per-channel ratios the
// upstream colours have, so the default palette reproduces upstream exactly.
const UPSTREAM=['#152e44','#132b3c','#0e2634','#456274','#193647','#213e4b','#05111e','#ffd48c']

const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))
const css=([r,g,b],a=1)=>a===1
  ? '#'+[r,g,b].map(v=>Math.round(Math.min(255,Math.max(0,v))).toString(16).padStart(2,'0')).join('')
  : `rgba(${[r,g,b].map(v=>Math.round(Math.min(255,Math.max(0,v)))).join(',')},${a})`

function shades(palette) {
  const base=UPSTREAM.map((hex,i)=>rgb(palette[i]??palette[palette.length-1]??hex))
  // derive(role, upstream target hex, alpha): scale role's colour like upstream does
  const derive=(role,target,alpha=1)=>{
    const from=rgb(UPSTREAM[role]), to=Array.isArray(target)?target:rgb(target)
    return css(base[role].map((v,i)=>from[i]?v*to[i]/from[i]:to[i]+v),alpha)
  }
  return { base:base.map(c=>css(c)), derive }
}

const TERRAINS={ mountains, forest, town, none(){} }

export function drawTerrain(canvas, width, height, lite, terrain, space=false) {
  const scale = Math.min(1.6, devicePixelRatio || 1)
  canvas.width = Math.round(width*scale)
  canvas.height = Math.round(height*scale)
  const ctx = canvas.getContext('2d')
  // Deep space (galaxy theme): no ground at all, the galaxy disc is 3D.
  if(space)return
  ctx.scale(scale, scale)
  const w=width, h=height, narrow=w<760
  const env={ ctx, w, h, lite, narrow, rng:random(8072), horizon:narrow ? .585 : .694, ...shades(terrain.palette) }
  env.fill=(points, color)=>{
    ctx.fillStyle=color
    ctx.beginPath()
    points.forEach(([x,y],i) => i ? ctx.lineTo(x*w,y*h) : ctx.moveTo(x*w,y*h))
    ctx.closePath()
    ctx.fill()
  }
  env.pine=(x,y,size,color,widthFactor)=>pine(ctx,x,y,size,color,widthFactor)
  ;(TERRAINS[terrain.type]??mountains)(env)
  ground(env, terrain.type!=='none')
}

function pine(ctx,x,y,height,color,widthFactor) {
  const half=height*widthFactor
  ctx.fillStyle=color
  ctx.beginPath()
  ctx.moveTo(x,y-height)
  for(let i=1;i<=7;i++) {
    const k=i/7, yy=y-height+height*k*.94, xx=half*k
    ctx.lineTo(x-xx,yy)
    ctx.lineTo(x-xx*.55,yy-height*.028)
  }
  ctx.lineTo(x-half*.12,y)
  ctx.lineTo(x+half*.12,y)
  for(let i=7;i>0;i--) {
    const k=i/7, yy=y-height+height*k*.94, xx=half*k
    ctx.lineTo(x+xx*.5,yy-height*.023)
    ctx.lineTo(x+xx,yy+height*.027)
  }
  ctx.closePath()
  ctx.fill()
}

function ridges(env, layers) {
  const { ctx, h, rng, horizon, fill }=env
  for(const [index, layer] of layers.entries()) {
    const base=horizon-.052+layer.offset
    const outline=[[-.14,base]]
    const faces=[]
    let x=-.16+index*.03
    while(x<1.21) {
      const span=.067+rng()*.18, elevation=layer.height*(.38+rng()*.68)
      const peak=x+span*(.30+rng()*.28), top=base-elevation
      const left=[x,base-.003], tip=[peak,top], right=[x+span,base]
      const a=[x+(peak-x)*.57,base-elevation*.51], b=[peak+(x+span-peak)*.26,base-elevation*.69]
      const c=[peak+(x+span-peak)*.58,base-elevation*.36]
      outline.push(left,a,tip,b,c,right)
      faces.push({left,tip,right,a,b,c,elevation,span})
      x+=span*.87
    }
    const body=ctx.createLinearGradient(0,(base-layer.height)*h,0,(base+.06)*h)
    body.addColorStop(0,layer.color)
    body.addColorStop(1,layer.haze)
    fill([...outline,[1.2,horizon+.1],[-.2,horizon+.1]],body)
    if(!layer.snow)continue
    for(const {tip,right,a,b,c,elevation,span} of faces) {
      const [px,py]=tip
      const ridge=[px+span*.13,py+elevation*.75]
      fill([tip,b,c,right,ridge,[px+span*.024,py+elevation*.31]], layer.shade)
      ctx.globalAlpha=.69
      fill([a,tip,b,[px+span*.045,py+elevation*.22],[px+span*.059,py+elevation*.45],
        [px-span*.013,py+elevation*.34],[px-span*.064,py+elevation*.51],
        [px-span*.082,py+elevation*.43]],layer.snow)
      ctx.globalAlpha=.27
      fill([tip,[px+span*.018,py+elevation*.27],ridge,[px+span*.085,py+elevation*.55],b],layer.snow)
      ctx.globalAlpha=1
    }
  }
}

function pineRows(env, rows, sizeScale=1, spacing=1) {
  const { w, h, rng, horizon, pine }=env
  for(let row=0;row<rows.length;row++) {
    const y=h*(horizon+row*.018)
    for(let x=-20;x<w+20;x+=(4+rng()*10)*spacing) {
      const slope=Math.pow(Math.abs(x/w-.57)*1.75,1.5)
      pine(x,y+rng()*h*.017+Math.sin(x/w*9+row)*h*.013,(.012+rng()*.039)*(1+slope*.62)*h*sizeScale,rows[row],.18+rng()*.12)
    }
  }
}

function mountains(env) {
  const { base, derive }=env
  ridges(env,[
    { offset:0, height:.17, color:base[0], snow:base[3], shade:derive(0,'#1c384c'), haze:derive(0,'#163644') },
    { offset:.034, height:.121, color:base[1], snow:derive(3,'#3c5969'), shade:derive(1,'#152e3e'), haze:derive(1,'#142d3c') },
    { offset:.068, height:.086, color:base[2], snow:derive(3,'#294854'), shade:derive(2,'#102a39'), haze:derive(2,'#122b38') },
  ])
  pineRows(env,[base[4],derive(4,'#102b3a'),derive(4,'#0a2331')])
}

function forest(env) {
  const { base, derive }=env
  ridges(env,[{ offset:.02, height:.07, color:base[0], haze:derive(0,'#163644') }])
  pineRows(env,[derive(4,'#1f4152'),base[4],derive(4,'#102b3a'),derive(4,'#0a2331')],1.9,.7)
}

function town(env) {
  const { ctx, w, h, rng, horizon, base, derive, narrow }=env
  ridges(env,[{ offset:.03, height:.06, color:base[0], haze:derive(0,'#163644') }])
  pineRows(env,[derive(4,'#1f4152')],1.1,1.4)
  const ground=h*(horizon+.03)
  const glow=rgb(base[7])
  let x=-10
  while(x<w+10) {
    const bw=(narrow?.07:.045)*w*(.7+rng()*.7), bh=h*(.03+rng()*.05)
    const roof=bh*(.35+rng()*.35), left=x, top=ground-bh
    const wall=rng()<.5?base[1]:base[2]
    ctx.fillStyle=wall
    ctx.fillRect(left,top,bw,bh)
    ctx.beginPath()
    ctx.moveTo(left-bw*.08,top)
    ctx.lineTo(left+bw/2,top-roof)
    ctx.lineTo(left+bw*1.08,top)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle=derive(3,'#456274',.85)
    ctx.beginPath()
    ctx.moveTo(left-bw*.08,top)
    ctx.lineTo(left+bw/2,top-roof)
    ctx.lineTo(left+bw*1.08,top)
    ctx.lineTo(left+bw*.96,top-roof*.12)
    ctx.lineTo(left+bw/2,top-roof*.8)
    ctx.lineTo(left+bw*.04,top-roof*.12)
    ctx.closePath()
    ctx.fill()
    const cols=Math.max(1,Math.round(bw/(h*.016))), rows=Math.max(1,Math.round(bh/(h*.022)))
    for(let r=0;r<rows;r++)for(let c=0;c<cols;c++) {
      if(rng()<.38)continue
      const cx=left+bw*(c+.5)/cols, cy=top+bh*(r+.45)/rows, s=h*.006
      const halo=ctx.createRadialGradient(cx,cy,0,cx,cy,s*4)
      halo.addColorStop(0,css(glow,.35))
      halo.addColorStop(1,css(glow,0))
      ctx.fillStyle=halo
      ctx.fillRect(cx-s*4,cy-s*4,s*8,s*8)
      ctx.fillStyle=css(glow,.92)
      ctx.fillRect(cx-s*.6,cy-s*.8,s*1.2,s*1.6)
    }
    x+=bw*(1.05+rng()*.5)
  }
}

function ground(env, sidePines) {
  const { ctx, w, h, rng, horizon, lite, narrow, fill, base, derive, pine }=env
  const snow=ctx.createLinearGradient(0,(horizon+.022)*h,0,h)
  snow.addColorStop(0,derive(5,'#163543'))
  snow.addColorStop(.18,base[5])
  snow.addColorStop(.54,derive(5,'#142b3c'))
  snow.addColorStop(1,base[6])
  fill([[-.1,horizon+.034],[.04,horizon+.043],[.2,horizon+.025],[.35,horizon+.047],[.55,horizon+.038],[.74,horizon+.045],[.9,horizon+.023],[1.1,horizon+.041],[1.1,1],[-.1,1]],snow)

  for(let j=0;j<12;j++) {
    const y=h*(horizon+.055+j*.021)
    const drift=ctx.createLinearGradient(0,y,0,y+h*.030)
    drift.addColorStop(0,derive(3,[119,170,184],0))
    drift.addColorStop(.45,derive(3,[119,170,184],.09))
    drift.addColorStop(1,derive(3,[119,170,184],0))
    ctx.fillStyle=drift
    ctx.beginPath()
    ctx.moveTo(-20,y)
    ctx.bezierCurveTo(w*.26,y-h*.016,w*.69,y+h*.029,w+20,y-h*.006)
    ctx.lineTo(w+20,y+h*.018)
    ctx.bezierCurveTo(w*.6,y+h*.04,w*.3,y+h*.012,-20,y+h*.026)
    ctx.fill()
  }
  const light=derive(3,[161,199,212],.10), dark=derive(6,[0,13,29],.15)
  for(let i=0;i<(lite?3200:13500);i++) {
    const x=rng()*w, y=h*(horizon+.05+rng()*(.95-horizon))
    const depth=(y/h-horizon)*3
    ctx.fillStyle=rng()<.5?light:dark
    ctx.fillRect(x,y,(.2+rng()*4.6)*depth,.3+depth*rng())
  }
  if(sidePines) {
    const right=derive(4,'#0a202d'), left=derive(4,'#0b202c')
    for(let i=0;i<34;i++) {
      const side=i%2, x=(side ? .84+rng()*.19 : rng()*.18-.01)*w
      const y=h*(horizon+.039+rng()*.025)
      pine(x,y,h*(.022+rng()*.057)*(narrow?.8:1),side?right:left,.19+rng()*.09)
    }
  }
  const vignette=ctx.createLinearGradient(0,h*.78,0,h)
  vignette.addColorStop(0,derive(6,[3,10,18],0))
  vignette.addColorStop(1,derive(6,[3,10,18],.61))
  ctx.fillStyle=vignette
  ctx.fillRect(0,h*.78,w,h*.22)
}
