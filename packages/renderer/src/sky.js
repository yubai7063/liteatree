import * as T from 'three'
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
  uniform vec3 horizonColor, zenithColor, auroraLow, auroraHigh, auroraViolet, starColor;
  uniform float auroraAmount, milkyAmount, glowAmount, starCut1, starCut2, moonAmount;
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
  float starfield(vec2 p,float grids,float cutoff) {
    vec2 g=p*grids, cell=floor(g), f=fract(g)-.5;
    float h=hash(cell+grids);
    vec2 s=vec2(hash(cell+56.),hash(cell-22.))-.5;
    float d=length(f-s*.70);
    return smoothstep(cutoff,1.,h) * (exp(-d*d*820.)+.19*exp(-d*d*115.))
      * (.82+.18*sin(time*.64+h*110.));
  }
  void main(){
    vec2 uv=vUv;
    vec2 p=vec2((uv.x-.5)*mix(clamp(aspect,.82,2.1),1.30,mobile),uv.y);
    vec3 c=mix(horizonColor,zenithColor,smoothstep(.13,.96,uv.y));
    c+=auroraLow*glowAmount*.55*exp(-max(uv.y-.3,0.)*6.5);
    c+=vec3(.037,.026,.092)*exp(-length((uv-vec2(.76,.72))*vec2(2.,3.))*2.);
    c+=vec3(.009,.044,.054)*clouds(vec2(p.x*6.,p.y*11.))*sin(uv.y*3.1);
    vec2 st=vec2(uv.x*aspect,uv.y);
    float stars=starfield(st,mix(163.,102.,lightweight),starCut1)*.63+starfield(st,mix(73.,48.,lightweight),starCut2)*.92;
    float milky=exp(-pow(uv.y-.62-(uv.x-.5)*.42,2.)*38.)*milkyAmount;
    stars+=milky*starfield(st,mix(240.,150.,lightweight),.55)*.9;
    c+=starColor*.16*milky*clouds(vec2(p.x*5.,p.y*9.)+3.);
    c+=starColor*stars*smoothstep(.16,.48,uv.y);
    vec2 a=p;
    a.y+=.20*a.x+.035*sin(a.x*6.+time*.05);
    vec3 lights=curtain(a,0.)*.67+curtain(a+vec2(.25,.16),1.)*.57;
    if(lightweight<.5)lights+=curtain(a-vec2(.20,.002),2.)*.35;
    c+=lights*auroraAmount*smoothstep(.28,.57,uv.y);
    vec2 moon=(uv-vec2(mix(.88,.82,mobile),.827))*vec2(aspect,1.);
    float moonR=length(moon);
    float moonMask=1.-smoothstep(.014,.015,moonR);
    vec2 moonSurface=moon*68.;
    float moonLight=.54+.28*clouds(moonSurface*8.)+.24*sqrt(max(0.,1.-length(moonSurface)));
    float crescent=smoothstep(.015,.023,length(moon-vec2(.008,.004)));
    c+=vec3(.73,.80,.82)*moonMask*moonLight*(.09+.91*crescent)*moonAmount;
    c+=vec3(.16,.22,.31)*exp(-moonR*31.)*.48*moonAmount;
    float grain=hash(gl_FragCoord.xy+fract(time)*.001)-.5;
    gl_FragColor=vec4(pow(max(c+grain*.013,0.),vec3(2.45)),1.);
    #include <colorspace_fragment>
  }
`

// Sky colours are stored as hex but used as raw shader values (hex/255), the
// space the upstream shader was written in, so defaults reproduce it exactly.
const raw=(hex)=>new T.Vector3(...[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255))
const SKY_MODES={
  aurora:{auroraAmount:1,milkyAmount:0,glowAmount:0},
  starfield:{auroraAmount:0,milkyAmount:1,glowAmount:0},
  gradient:{auroraAmount:0,milkyAmount:0,glowAmount:1},
}
const COLOR_UNIFORMS=['horizonColor','zenithColor','auroraLow','auroraHigh','auroraViolet','starColor']

/** Screen-space backdrop: shader sky plus a painted terrain layer. */
export function makeSky(lite, config) {
  const scene = new T.Scene()
  const camera = new T.Camera()
  const quad = new T.PlaneGeometry(2, 2)
  const uniforms = { time:{value:0}, aspect:{value:1}, mobile:{value:0}, lightweight:{value:lite?1:0},
    auroraAmount:{value:1}, milkyAmount:{value:0}, glowAmount:{value:0}, starCut1:{value:.73}, starCut2:{value:.94}, moonAmount:{value:1} }
  for(const name of COLOR_UNIFORMS) uniforms[name]={value:new T.Vector3()}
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
    drawTerrain(texture.image, width, height, lite, next.terrain, next.theme==='galaxy-dream')
    texture.needsUpdate = true
  }
  function update(next) {
    config=next
    const { sky:s }=next
    uniforms.auroraAmount.value=SKY_MODES[s.type].auroraAmount
    uniforms.milkyAmount.value=SKY_MODES[s.type].milkyAmount
    uniforms.glowAmount.value=SKY_MODES[s.type].glowAmount
    COLOR_UNIFORMS.forEach((name,i)=>uniforms[name].value.copy(raw(s.colors[i]??s.colors[s.colors.length-1])))
    uniforms.starCut1.value=T.MathUtils.lerp(.9,.56,s.starDensity)
    uniforms.starCut2.value=T.MathUtils.lerp(.985,.895,s.starDensity)
    uniforms.moonAmount.value=next.theme==='galaxy-dream'?0:1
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
