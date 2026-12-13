import * as T from 'three'
import { moonPhase } from '@tree/config/moon'
import { drawTerrain } from './terrain'

const screenVertex = `
  varying vec2 vUv;
  void main(){ vUv=uv; gl_Position=vec4(position.xy, 1.0, 1.0); }
`

const skyFragment = `
  uniform float time;
  uniform float aspect;
  uniform float mobile;
  uniform float lightweight;
  uniform vec3 horizonColor, zenithColor, starColor;
  uniform float starOn, starCut1, starCut2, starGain, starSize, twinkle, twinkleRate;
  uniform vec3 auroraLow, auroraHigh, auroraViolet;
  uniform float auroraAmount, auroraLift, auroraSlope;
  uniform vec3 milkyHaze, milkyCore, milkyDust;
  uniform float milkyAmount, milkySlope;
  uniform vec3 glowLow, glowHigh, glowTop;
  uniform float glowAmount, glowBase, glowDecay;
  uniform float moonOn, moonPhase;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453123); }
  float noise(vec2 p){
    vec2 i=floor(p), f=fract(p);
    vec2 u=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);
  }
  float clouds(vec2 p){
    return .54*noise(p)+.25*noise(p*2.1)+.12*noise(p*4.2)+.06*noise(p*8.4);
  }
  vec3 curtain(vec2 p,float id){
    float x=p.x;
    float arc=.69+id*.115+.113*sin(x*2.3+id*1.26+time*.062)
      +.065*sin(x*5.5+id*2.4-time*.075)+.036*sin(x*10.8+id*.8+time*.09);
    float height=p.y-arc;
    float folds=x+.038*sin(10.*x+time*.15+id*2.)+.018*sin(p.y*5.+x*14.);
    float ribs=pow(.15+.85*noise(vec2(folds*75.,id*5.3)),1.6);
    float fine=noise(vec2(folds*220.,p.y*8.+time*.09));
    float vein=sin(folds*63.+id*7.)*.5+.5;
    float band=exp(-abs(height)*56.);
    float rays=smoothstep(-.035,.025,height)*exp(-max(height,0.)*7.5);
    float envelope=smoothstep(-.83,-.47,x)*(1.-smoothstep(.55,1.16,x));
    float variation=.28+.72*clouds(vec2(x*8.+id*9.,time*.14));
    vec3 teal=mix(auroraLow,auroraHigh,pow(band,1.5));
    vec3 violet=auroraViolet;
    vec3 shade=mix(teal,violet,smoothstep(.025,.17,height)*(.55+.42*sin(x*4.+id)*sin(x*4.+id)));
    return (shade*(band*(.45+.33*fine)+rays*(.17+1.9*ribs*mix(.4,1.,vein)))+
      (auroraLow+auroraHigh)*.11*exp(-abs(height)*16.))*variation*envelope*(1.-id*.16);
  }
  // One star per cell. starSize widens the core only: the halo stays inside its cell. With twinkle on, about
  // two thirds of the stars pulse, each at its own rate and phase, instead of the gentle shared shimmer.
  float starfield(vec2 p,float grids,float cutoff,float size) {
    vec2 g=p*grids, cell=floor(g), f=fract(g)-.5;
    float h=hash(cell+grids);
    vec2 s=vec2(hash(cell+56.),hash(cell-22.))-.5;
    float d=length(f-s*.70);
    float core=d/size;
    float shimmer=.82+.18*sin(time*.64+h*110.);
    float r=hash(cell+grids*3.17);
    float pulse=pow(.5+.5*sin(time*twinkleRate*(.45+r*1.1)+r*61.),2.5)*1.7+.06;
    shimmer=mix(shimmer,mix(shimmer,pulse,step(.33,r)),twinkle);
    return smoothstep(cutoff,1.,h) * (exp(-core*core*820.)+.19*exp(-d*d*115.)) * shimmer;
  }
  void main(){
    vec2 uv=vUv;
    vec2 p=vec2((uv.x-.5)*mix(clamp(aspect,.82,2.1),1.30,mobile),uv.y);
    vec3 c=mix(horizonColor,zenithColor,smoothstep(.13,.96,uv.y));
    // Horizon glow: a wide wash, a brighter band hugging the horizon, and a tint higher up.
    float gy=max(uv.y-glowBase,0.);
    c+=glowLow*glowAmount*.55*exp(-gy*glowDecay);
    c+=glowHigh*glowAmount*.3*exp(-gy*glowDecay*2.4)*smoothstep(glowBase-.2,glowBase,uv.y);
    c+=glowTop*glowAmount*.22*exp(-abs(uv.y-glowBase-.3)*5.);
    c+=vec3(.037,.026,.092)*exp(-length((uv-vec2(.76,.72))*vec2(2.,3.))*2.);
    c+=vec3(.009,.044,.054)*clouds(vec2(p.x*6.,p.y*11.))*sin(uv.y*3.1);
    vec2 st=vec2(uv.x*aspect,uv.y);
    float stars=(starfield(st,mix(163.,102.,lightweight),starCut1,starSize)*.63
      +starfield(st,mix(73.,48.,lightweight),starCut2,starSize)*.92)*starGain*starOn;
    // Milky way: a coloured haze, a brighter core with a dark rift, dust at the edges and a dense band of faint stars.
    float across=uv.y-.62-(uv.x-.5)*milkySlope;
    float milky=exp(-across*across*38.);
    float core=exp(-across*across*150.);
    float dust=clouds(vec2(p.x*5.,p.y*9.)+3.);
    float rift=smoothstep(.42,.72,clouds(vec2(p.x*11.,p.y*19.)+7.));
    vec3 band=milkyHaze*milky*(.2+.9*dust)+milkyCore*core*(.35+.9*dust)*(1.-.55*rift)+milkyDust*milky*(1.-core)*.9*dust;
    c+=(band*.65+starColor*.16*milky*dust)*milkyAmount*smoothstep(.1,.42,uv.y);
    stars+=milky*milkyAmount*starfield(st,mix(240.,150.,lightweight),.55,1.)*.9;
    c+=starColor*stars*smoothstep(.16,.48,uv.y);
    vec2 a=p;
    a.y+=auroraSlope*a.x+.035*sin(a.x*6.+time*.05)-auroraLift;
    vec3 lights=curtain(a,0.)*.67+curtain(a+vec2(.25,.16),1.)*.57;
    if(lightweight<.5)lights+=curtain(a-vec2(.20,.002),2.)*.35;
    c+=lights*auroraAmount*smoothstep(.28+auroraLift,.57+auroraLift,uv.y);
    // Moon: a lit sphere whose sun direction follows the phase (0 new, .25 first quarter lit on the right, .5 full).
    vec2 moon=(uv-vec2(mix(.88,.82,mobile),.827))*vec2(aspect,1.);
    float moonR=length(moon);
    float moonMask=1.-smoothstep(.014,.015,moonR);
    vec2 moonSurface=moon*68.;
    float moonLight=.54+.28*clouds(moonSurface*8.)+.24*sqrt(max(0.,1.-length(moonSurface)));
    vec3 normal=vec3(moonSurface,sqrt(max(0.,1.-dot(moonSurface,moonSurface))));
    float angle=moonPhase*6.2831853;
    float lit=smoothstep(-.08,.08,dot(normal,vec3(sin(angle),0.,-cos(angle))));
    float full=.5-.5*cos(angle);
    c+=vec3(.73,.80,.82)*moonMask*moonLight*(.05+.95*lit)*moonOn;
    c+=vec3(.16,.22,.31)*exp(-moonR*31.)*.48*(.2+.8*full)*moonOn;
    float grain=hash(gl_FragCoord.xy+fract(time)*.001)-.5;
    gl_FragColor=vec4(pow(max(c+grain*.013,0.),vec3(2.45)),1.);
    #include <colorspace_fragment>
  }
`

// Sky colours are stored as hex but used as raw shader values (hex/255), the
// space the upstream shader was written in, so defaults reproduce it exactly.
const raw=(hex)=>new T.Vector3(...[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255))
// Piecewise-linear slider → shader value. Knots put the version 1 values at the sliders' default positions.
function knots(xs,ys) {
  return v=>{
    for(let i=1;i<xs.length;i++) if(v<=xs[i]) return T.MathUtils.lerp(ys[i-1],ys[i],(v-xs[i-1])/(xs[i]-xs[i-1]))
    return ys[ys.length-1]
  }
}
const amount=knots([0,.5,1],[0,1,2.4])
const starCut1=knots([0,.2,.6,1],[.97,.9,.56,.22])
const starCut2=knots([0,.2,.6,1],[.997,.985,.895,.68])
const starGain=knots([0,.35,1],[.35,1,3.4])
const starSize=knots([0,.3,1],[.7,1,2.3])
const twinkleRate=knots([0,1],[.5,7])
// Positive slope lowers the right end of the curtains; 0.35 is the upstream .20.
const auroraSlope=knots([0,.35,1],[.65,.2,-.65])
const auroraLift=knots([0,.5,1],[-.2,0,.14])
const glowBase=knots([0,.5,1],[.16,.3,.46])
const glowDecay=knots([0,.5,1],[12,6.5,2.6])
const milkySlope=knots([0,1],[-.9,.9])
const COLOR_UNIFORMS=['horizonColor','zenithColor','starColor','auroraLow','auroraHigh','auroraViolet',
  'milkyHaze','milkyCore','milkyDust','glowLow','glowHigh','glowTop']
const FLOAT_UNIFORMS=['starOn','starCut1','starCut2','starGain','starSize','twinkle','twinkleRate','auroraAmount','auroraLift','auroraSlope',
  'milkyAmount','milkySlope','glowAmount','glowBase','glowDecay','moonOn','moonPhase']

/** Screen-space backdrop: shader sky plus a painted terrain layer. */
export function makeSky(lite, config) {
  const scene = new T.Scene()
  const camera = new T.Camera()
  const quad = new T.PlaneGeometry(2, 2)
  const uniforms = { time:{value:0}, aspect:{value:1}, mobile:{value:0}, lightweight:{value:lite?1:0} }
  for(const name of COLOR_UNIFORMS) uniforms[name]={value:new T.Vector3()}
  for(const name of FLOAT_UNIFORMS) uniforms[name]={value:0}
  const sky = new T.Mesh(quad, new T.ShaderMaterial({ uniforms, vertexShader:screenVertex, fragmentShader:skyFragment, depthTest:false, depthWrite:false }))
  sky.frustumCulled = false
  scene.add(sky)
  const texture = new T.CanvasTexture(document.createElement('canvas'))
  texture.colorSpace = T.SRGBColorSpace
  const terrain = new T.Mesh(quad, new T.ShaderMaterial({
    uniforms:{ image:{value:texture} }, vertexShader:screenVertex,
    fragmentShader:'uniform sampler2D image; varying vec2 vUv; void main(){gl_FragColor=texture2D(image,vUv); #include <colorspace_fragment> }'.replace('#include', '\n#include').replace('> }','>\n}'),
    transparent:true, depthTest:false, depthWrite:false,
  }))
  terrain.frustumCulled = false
  terrain.renderOrder = 1
  scene.add(terrain)
  let width=0, height=0, painted=''
  function paint(next) {
    const key=JSON.stringify([next.terrain.type,next.terrain.palette,next.theme,width,height])
    if(!width || key===painted)return
    painted=key
    // Galaxy theme with no terrain is deep space: no snowfield either, the galaxy disc is the ground (galaxy.js).
    drawTerrain(texture.image, width, height, lite, next.terrain, next.theme==='galaxy-dream' && next.terrain.type==='none')
    texture.needsUpdate = true
  }
  function update(next) {
    config=next
    const { horizon, zenith, stars, aurora, milkyWay, glow, moon }=next.sky
    const u=uniforms
    const colors={ horizonColor:horizon, zenithColor:zenith, starColor:stars.color,
      auroraLow:aurora.colors[0], auroraHigh:aurora.colors[1], auroraViolet:aurora.colors[2],
      milkyHaze:milkyWay.colors[0], milkyCore:milkyWay.colors[1], milkyDust:milkyWay.colors[2],
      glowLow:glow.colors[0], glowHigh:glow.colors[1], glowTop:glow.colors[2] }
    for(const name of COLOR_UNIFORMS) u[name].value.copy(raw(colors[name]))
    u.starOn.value=stars.enabled?1:0
    u.starCut1.value=starCut1(stars.density)
    u.starCut2.value=starCut2(stars.density)
    u.starGain.value=starGain(stars.brightness)
    u.starSize.value=starSize(stars.size)
    u.twinkle.value=stars.twinkle?1:0
    u.twinkleRate.value=twinkleRate(stars.twinkleSpeed)
    u.auroraAmount.value=aurora.enabled?amount(aurora.intensity):0
    u.auroraLift.value=auroraLift(aurora.height)
    u.auroraSlope.value=auroraSlope(aurora.tilt)
    u.milkyAmount.value=milkyWay.enabled?amount(milkyWay.intensity):0
    u.milkySlope.value=milkySlope(milkyWay.tilt)
    u.glowAmount.value=glow.enabled?amount(glow.intensity):0
    u.glowBase.value=glowBase(glow.height)
    u.glowDecay.value=glowDecay(glow.height)
    u.moonOn.value=moon.enabled?1:0
    u.moonPhase.value=moonPhase().phase
    paint(next)
  }
  update(config)
  return {
    scene, camera, uniforms, update,
    resize(w, h) {
      width=w; height=h
      uniforms.aspect.value = w / h
      uniforms.mobile.value = w < 760 ? 1 : 0
      paint(config)
    },
    dispose() { quad.dispose(); sky.material.dispose(); terrain.material.dispose(); texture.dispose() },
  }
}
