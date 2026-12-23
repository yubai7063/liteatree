import * as T from 'three'
import { stardustShares } from '@tree/config'

// Strays: stardust that does not go home while the opening builds the tree. It keeps floating around it and then
// becomes the photos: each photo's strays draw its frame and fill it with its colours, and the photo fades in
// over them (gallery.js). Their number follows the number of photos.
const PER_PHOTO = 148
const jitter = () => .5 + (Math.random() - .5) * .8 // of a cell, so the picture is no visible grid
const TOTAL = { lite: 1600, touch: 6000, full: 14800 }
// The frame's rail and the picture inside it, as in metalFrame (gallery.js), at a hanging card's scale.
const FRAME = 1.26, PICTURE = 1.12, CARD_SCALE = .87

/** How solid the photo itself is at t (0..1) of its entry; its strays go out over the end of it. */
export const photoOpacity = t => T.MathUtils.smoothstep(t, .2, .8)

/** How many strays one photo gets: grid² of them for the picture, the rest for the frame. */
export function strayShare(photos, kind) {
  const each = Math.max(16, Math.min(PER_PHOTO, Math.floor(TOTAL[kind] / Math.max(1, photos))))
  return { each, grid: Math.floor(Math.sqrt(each * .44)) }
}

const vertexShader = `
  uniform highp sampler2D cards; // per photo: position and gather t; rotation (quaternion); reveal t
  uniform vec3 center;
  uniform float core, gather, turn, shown, time, pixels, audio;
  attribute vec2 target;
  attribute vec3 color;
  attribute vec3 paint;
  attribute float seed, slot, inside;
  varying vec3 vColor;
  varying float vLight;
  void main(){
    vec4 place=texelFetch(cards,ivec2(0,int(slot+.5)),0);
    vec4 q=texelFetch(cards,ivec2(1,int(slot+.5)),0);
    // t forms the frame shape (while the tree builds); rev fades the cluster into the photo (with the topper's burst).
    float t=place.w, rev=texelFetch(cards,ivec2(2,int(slot+.5)),0).x, s=seed*6.283185;
    vec3 chance=fract(vec3(seed*127.13,seed*311.71,seed*74.37));
    // Floating: in the burst ball with the other stardust (same drift, fly-in and turn as pointVertex in tree.js).
    vec3 p=center+position*core;
    p+=vec3(sin(time*.61+s)*.61,cos(time*.48+s)*.56,sin(time*.54+s)*.62);
    float arrive=clamp((gather-chance.x*.5)/.5,0.,1.);
    if(arrive<1.){
      vec3 away=normalize(position+(chance.zxy-.5)*1.1);
      p=mix(center+away*core*(1.8+2.6*chance.y),p,1.-pow(1.-arrive,2.4));
    }
    float tc=cos(turn), ts=sin(turn);
    p.xz=vec2(p.x*tc-p.z*ts,p.x*ts+p.z*tc);
    // Forming: every stray takes its place in the frame, on a curve of its own.
    float go=clamp((t-chance.y*.2)/.56,0.,1.);
    go=go*go*go*(go*(go*6.-15.)+10.);
    vec3 local=vec3(target,.075);
    vec3 formed=place.xyz+local+2.*cross(q.xyz,cross(q.xyz,local)+q.w*local);
    p=mix(p,formed,go)+sin(go*3.14159)*(chance.zxy-.5)*1.8;
    float wave=.5+.5*sin(time*(1.3+seed*3.)+s*4.);
    float painted=smoothstep(.05,.4,rev);
    vColor=mix(color*(.75+.6*wave+audio*.35),paint,painted*go);
    vLight=smoothstep(0.,.55,arrive)*shown*mix(1.,inside>.5?mix(.22,.8,painted):.95,go)*(1.-smoothstep(.55,1.,rev));
    vec4 mv=modelViewMatrix*vec4(p,1.);
    float size=mix(3.+4.*chance.z*chance.z,inside>.5?mix(2.6,6.5,painted):3.6,go);
    gl_PointSize=clamp(size*pixels*35./max(1.,-mv.z),1.,94.);
    gl_Position=projectionMatrix*mv;
  }
`
const fragmentShader = `
  varying vec3 vColor;
  varying float vLight;
  void main(){
    if(vLight<.002)discard;
    float r=length(gl_PointCoord*2.-1.);
    float core=exp(-r*r*18.);
    float light=exp(-r*r*5.)*.7+core*.7-.006;
    if(light<=0.)discard;
    gl_FragColor=vec4(vColor*(1.+core*.5),light*vLight);
    #include <colorspace_fragment>
  }
`

/** photos: [{ home: Vector3, image }] in slot order. tree: TreeConfig.tree, for the stardust's colours. */
export function makeStrays(photos, kind, tree, centerY) {
  const { each, grid } = strayShare(photos.length, kind)
  const rows = { position: [], target: [], color: [], paint: [], seed: [], slot: [], inside: [] }
  const shares = stardustShares(tree)
  const cuts = [shares.primary, shares.primary + shares.accent, shares.primary + shares.accent + shares.white]
  const tints = [tree.primary, tree.accent, '#fff2d5', '#a6defb'].map(value => new T.Color(value))
  const gold = new T.Color('#ffc878')
  const heading = new T.Vector3(), side = new T.Vector3()
  const outline = each - grid * grid
  photos.forEach(({ home }, slot) => {
    side.set(home.x, home.y - centerY, home.z).normalize()
    for (let i = 0; i < each; i++) {
      // They float anywhere around the tree, more of them on their photo's side, so few cross the tree later.
      heading.randomDirection().addScaledVector(side, .8).normalize().multiplyScalar(.62 + Math.random() * .5)
      rows.position.push(heading.x, heading.y, heading.z)
      const cell = i - outline
      if (cell < 0) {
        const along = i / outline * 4, edge = Math.floor(along), at = (along - edge - .5) * FRAME, out = FRAME / 2 + (Math.random() - .5) * .05
        rows.target.push(...[[at, out], [out, -at], [-at, -out], [-out, at]][edge].map(value => value * CARD_SCALE))
      } else {
        rows.target.push(...[(cell % grid + jitter()) / grid - .5, .5 - (Math.floor(cell / grid) + jitter()) / grid].map(value => value * PICTURE * CARD_SCALE))
      }
      const pick = Math.random(), tint = tints[pick < cuts[0] ? 0 : pick < cuts[1] ? 1 : pick < cuts[2] ? 2 : 3]
      rows.color.push(tint.r, tint.g, tint.b)
      rows.paint.push(gold.r, gold.g, gold.b)
      rows.seed.push(Math.random())
      rows.slot.push(slot)
      rows.inside.push(cell < 0 ? 0 : 1)
    }
  })
  const geometry = new T.BufferGeometry()
  for (const [name, values] of Object.entries(rows)) {
    geometry.setAttribute(name, new T.Float32BufferAttribute(values, values.length / rows.seed.length))
  }
  const data = new Float32Array(photos.length * 12)
  const cards = new T.DataTexture(data, 3, photos.length, T.RGBAFormat, T.FloatType)
  const uniforms = {
    cards: { value: cards }, center: { value: new T.Vector3(0, centerY, 0) }, core: { value: 7 }, gather: { value: 1 },
    turn: { value: 0 }, shown: { value: 1 }, time: { value: 0 }, pixels: { value: 1 }, audio: { value: 0 },
  }
  const material = new T.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false,
  })
  const points = new T.Points(geometry, material)
  points.frustumCulled = false

  /** Gives the strays inside a frame the colours of its picture (square crop, as on the card). */
  function paint(slot, image) {
    const width = image?.naturalWidth || image?.width, height = image?.naturalHeight || image?.height
    if (!grid || !width || !height) return
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = grid
    const context = canvas.getContext('2d', { willReadFrequently: true })
    const crop = Math.min(width, height), colour = new T.Color(), attribute = geometry.getAttribute('paint')
    let pixels
    try {
      context.drawImage(image, (width - crop) / 2, (height - crop) / 2, crop, crop, 0, 0, grid, grid)
      pixels = context.getImageData(0, 0, grid, grid).data
    } catch { return } // unreadable image: the strays stay golden
    for (let cell = 0; cell < grid * grid; cell++) {
      colour.setRGB(pixels[cell * 4] / 255, pixels[cell * 4 + 1] / 255, pixels[cell * 4 + 2] / 255, T.SRGBColorSpace)
      attribute.setXYZ(slot * each + outline + cell, colour.r, colour.g, colour.b)
    }
    attribute.needsUpdate = true
  }
  photos.forEach(({ image }, slot) => paint(slot, image))

  return {
    points, paint,
    /** Where photo slot hangs now, how far its frame has gathered (gather), and how far it has faded in (reveal). */
    place(slot, position, quaternion, gather, reveal) {
      data.set([position.x, position.y, position.z, gather,
        quaternion.x, quaternion.y, quaternion.z, quaternion.w, reveal, 0, 0, 0], slot * 12)
    },
    frame(state) {
      for (const [name, value] of Object.entries(state)) uniforms[name].value = value
      cards.needsUpdate = true
    },
    dispose() {
      geometry.dispose()
      material.dispose()
      cards.dispose()
    },
  }
}
