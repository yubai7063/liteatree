import * as T from 'three'
import { random } from './random'
import { stardustShares } from '@tree/config/stardust'

// 鎏金星河 (theme 'galaxy-dream'): a tree woven from swirling light strands,
// an orbit-ringed star on top, a blue-and-gold galaxy disc underneath, and an
// opening where three particle rings orbit a core before the tree swirls in.
// Everything except the topper rings is points, so the tree joins the shared
// vortex intro, burst and float animations of makePoints (tree.js). Colours follow the stardust settings:
// the strands are the primary, the tip sparkles split by the coloured-stardust shares (stardustShares).

const TAU = Math.PI * 2

// Plain glowing points for the opening rings: no burst/vortex, just a fade.
const ringVertex = `
  uniform float time; uniform float pixels; uniform float fade;
  attribute float seed; attribute float size; attribute vec3 color;
  varying vec3 vColor; varying float vAlpha;
  void main(){
    vec4 mv=modelViewMatrix*vec4(position,1.);
    float twinkle=.7+.3*sin(time*3.+seed*40.);
    vColor=color*twinkle;
    vAlpha=fade;
    gl_PointSize=clamp(size*pixels*35./max(1.,-mv.z),1.,48.);
    gl_Position=projectionMatrix*mv;
  }
`
const ringFragment = `
  varying vec3 vColor; varying float vAlpha;
  void main(){
    vec2 p=gl_PointCoord*2.-1.;
    float r=length(p);
    float glow=exp(-r*r*10.)*(1.-smoothstep(.6,1.,r))+exp(-r*r*40.)*.8;
    float a=glow*vAlpha;
    if(a<.01)discard;
    gl_FragColor=vec4(vColor*(1.+exp(-r*r*40.)),a);
    #include <colorspace_fragment>
  }
`
function ringPoints(rows) {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(rows.flatMap(r => r.position), 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(rows.flatMap(r => r.color), 3))
  geometry.setAttribute('seed', new T.Float32BufferAttribute(rows.map(r => r.seed), 1))
  geometry.setAttribute('size', new T.Float32BufferAttribute(rows.map(r => r.size), 1))
  const material = new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, pixels: { value: 1 }, fade: { value: 1 } },
    vertexShader: ringVertex, fragmentShader: ringFragment,
    transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false,
  })
  const points = new T.Points(geometry, material)
  points.frustumCulled = false
  return points
}

// Portrait framing outline (scene.js portraitFit), in tree space: the orbit rings' top (topper at startY+height+.55
// = 8.15, rings up to 1.15 across plus the core's glow), the disc rim's lowest front edge and its left and right
// sides (rim radius 7.2 ± 1.1 on y = startY-.42; the disc turns, so its z squash of .92 does not hold).
// The loose dust beyond the rim may fall off screen.
export const GALAXY_FIT_POINTS = [[0, 9.5, 0], [0, -6.1, 8.1], [-8.1, -6.1, 0], [8.1, -6.1, 0]]

const tint = (hex, gain) => new T.Color(hex).multiplyScalar(gain).toArray()

/**
 * helpers: { makePoints, introTarget, burstTarget, widthAt, startY, height } from tree.js
 * settings: tree.js settings (particles, primary, accent, primaryEnabled, primaryBrightness, accentEnabled,
 * accentBrightness, colorMix)
 */
export function makeGalaxy(lite, settings, helpers) {
  const { makePoints, introTarget, burstTarget, widthAt, startY, height } = helpers
  const group = new T.Group()
  const rng = random(52817), burstRng = random(91733), sphereRng = random(30411)
  // With the primary stardust switched off the strands fall back to the warm white of the classic stardust.
  const primary = new T.Color(settings.primaryEnabled ? settings.primary : '#fff2d5'), accent = new T.Color(settings.accent)
  // Brightness 0 is the look this theme shipped with; higher lifts the dim strands like the classic stardust.
  const primaryGlow = settings.primaryEnabled ? settings.primaryBrightness : 0
  const accentGain = 1 + settings.accentBrightness * .6
  // The burst ball, as in particleRows: most land in the dense core, the rest scatter toward the shell.
  const ball = () => {
    const b = sphereRng() < .68 ? burstTarget(sphereRng) : burstTarget(sphereRng, 1, 1).multiplyScalar(1 + Math.pow(sphereRng(), 1.7) * 1.08)
    return [b.x, b.y, b.z, 1]
  }

  // --- Strand tree: stacked tiers, each a skirt of curved light strands ---
  const strands = []
  const tiers = lite ? 11 : 16
  const total = Math.max(1200, settings.particles)
  const tierWeights = Array.from({ length: tiers }, (_, j) => widthAt(j / (tiers - 1) * .93 + .03))
  const weightSum = tierWeights.reduce((a, b) => a + b, 0)
  for (let j = 0; j < tiers; j++) {
    const t = j / (tiers - 1) * .93 + .03
    const y0 = startY + 1.1 + height * t * .93
    const maxR = widthAt(t) * 1.12 + .18
    const arms = Math.max(5, Math.round(7 + maxR * 1.6))
    const count = Math.round(total * tierWeights[j] / weightSum)
    for (let i = 0; i < count; i++) {
      const arm = i % arms
      const u = Math.pow(rng(), .7)                       // along the strand, denser outside
      const r = maxR * (.12 + .88 * u)
      const sweep = 1.25 + rng() * .25                     // how far a strand curls
      const thread = (rng() - .5) * .16                    // parallel threads in a bundle
      const a = arm / arms * TAU + j * .61 + u * sweep + thread
      const droop = Math.pow(u, 1.7) * (.45 + maxR * .08)
      const x = Math.cos(a) * r, z = Math.sin(a) * r
      const y = y0 - droop + (rng() - .5) * .08
      const bright = rng()
      const edge = u > .82 ? 1.25 : 1
      const target = introTarget(burstRng)
      strands.push({
        position: [x, y, z], drift: [target.x - x, target.y - y, target.z - z], sphere: ball(),
        color: primary.clone().multiplyScalar((.26 + primaryGlow * .2 + bright * (.44 + primaryGlow * .2)) * edge).toArray(),
        seed: rng(), size: 1.05 + bright * bright * 2.5, kind: 0,
      })
    }
  }
  // Bright core running up the middle
  const coreCount = lite ? 260 : 700
  for (let i = 0; i < coreCount; i++) {
    const k = rng(), r = Math.abs(rng() - .5) * .5 * (1 - k * .6)
    const a = rng() * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r
    const y = startY + .6 + height * k * .98
    const target = introTarget(burstRng)
    strands.push({
      position: [x, y, z], drift: [target.x - x, target.y - y, target.z - z], sphere: ball(),
      color: primary.clone().multiplyScalar(.32 + primaryGlow * .2 + rng() * .3).toArray(),
      seed: rng(), size: 1 + rng() * 2.2, kind: 0,
    })
  }
  const strandPoints = makePoints(strands)
  group.add(strandPoints)

  // --- Four-point sparkles on the strand tips ---
  const sparkles = []
  // Coloured sparkles split primary : accent by the stardust shares; one in four is pink or ice blue.
  const shares = stardustShares(settings)
  const coloured = shares.primary + shares.accent
  const accentCut = coloured > 0 ? shares.accent / coloured : 0
  const pink = new T.Color('#ffb6dc'), ice = new T.Color('#a9e6ff')
  const sparkleTint = () => {
    const p = rng()
    if (p >= .75 || coloured === 0) return { tint: rng() < .5 ? pink : ice, gain: 1 }
    return p / .75 < accentCut ? { tint: accent, gain: accentGain } : { tint: primary, gain: 1 }
  }
  const sparkleCount = lite ? 90 : 210
  for (let i = 0; i < sparkleCount; i++) {
    const t = Math.pow(rng(), 1.1) * .93 + .03
    const r = (widthAt(t) * 1.12 + .18) * (.7 + rng() * .32)
    const a = rng() * TAU
    const x = Math.cos(a) * r, z = Math.sin(a) * r
    const y = startY + 1.1 + height * t * .93 - .35
    const big = rng() > .8
    const target = introTarget(burstRng)
    const { tint, gain } = sparkleTint()
    sparkles.push({
      position: [x, y, z], drift: [target.x - x, target.y - y, target.z - z], sphere: ball(),
      color: tint.clone().multiplyScalar((big ? 1.4 : .95) * gain).toArray(),
      seed: rng(), size: big ? 13 + rng() * 6 : 6 + rng() * 5, kind: .9,
    })
  }
  const sparklePoints = makePoints(sparkles)
  group.add(sparklePoints)

  // --- Galaxy disc underneath: blue body, golden spiral arms, silver rim ---
  const disc = []
  const discCount = lite ? 3200 : 12000
  const discY = startY - .42
  const blue = new T.Color('#5fa8ff'), deepBlue = new T.Color('#3a78d8'), gold = new T.Color('#ffd66b'), silver = new T.Color('#eef4ff')
  for (let i = 0; i < discCount; i++) {
    const zone = rng()
    let r, a, c, size = 1.45 + rng() * 2.1, yJitter = .07
    if (zone < .48) {                                       // inner body, with two golden arms
      r = 1.2 + Math.pow(rng(), .8) * 6.2
      const armAngle = Math.log(r) * 2.1
      const arm = rng() < .5 ? 0 : Math.PI
      const onArm = rng() < .42
      a = onArm ? armAngle + arm + (rng() - .5) * .55 : rng() * TAU
      c = onArm ? gold.clone().multiplyScalar(.75 + rng() * .55) : (rng() < .5 ? blue : deepBlue).clone().multiplyScalar(.62 + rng() * .55)
    } else if (zone < .9) {                                 // dense silver rim
      r = 7.2 + (rng() + rng() - 1) * 1.1
      a = rng() * TAU
      c = silver.clone().multiplyScalar(.55 + rng() * .6)
      yJitter = .22
      size = 1.3 + rng() * 2.3
    } else {                                                // loose dust beyond the rim
      r = 8.4 + Math.pow(rng(), .6) * 3.6
      a = rng() * TAU
      c = silver.clone().multiplyScalar(.28 + rng() * .42)
      yJitter = .35
    }
    const x = Math.cos(a) * r, z = Math.sin(a) * r * .92
    const y = discY + (rng() - .5) * yJitter * 2
    const out = .35 + rng() * .5
    disc.push({
      position: [x, y, z], drift: [x * out, rng() * 1.5, z * out],
      color: c.toArray(), seed: rng(), size, kind: rng() > .985 ? .6 : 0,
    })
  }
  const discPoints = makePoints(disc)
  const discGroup = new T.Group()
  discGroup.add(discPoints)
  group.add(discGroup)

  // --- Topper: a bright star core inside three orbit rings ---
  const topper = new T.Group()
  topper.position.y = startY + height + .55
  const core = makePoints([
    { position: [0, 0, 0], drift: [0, 0, 0], color: tint('#f4f8ff', 1.3), seed: .3, size: 120, kind: .85 },
    { position: [0, 0, 0], drift: [0, 0, 0], color: tint('#9fc8ff', .5), seed: .7, size: 200, kind: 0 },
  ])
  topper.add(core)
  const ringMaterial = new T.MeshBasicMaterial({ color: '#d6e6ff', transparent: true, opacity: .85, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })
  const rings = [[.95, .9, .2], [1.15, -.5, .9], [.8, .3, -1.1]].map(([radius, tiltX, tiltZ]) => {
    const pivot = new T.Group()
    pivot.rotation.set(tiltX, 0, tiltZ)
    const mesh = new T.Mesh(new T.TorusGeometry(radius, .014, 6, 96), ringMaterial)
    mesh.rotation.x = Math.PI / 2
    pivot.add(mesh)
    topper.add(pivot)
    return pivot
  })
  const lamp = new T.PointLight('#cfe0ff', 10, 12, 2)
  topper.add(lamp)
  group.add(topper)

  // --- Opening: three particle rings orbiting a glowing core ---
  const intro = new T.Group()
  intro.position.y = .9
  const introRows = []
  const introRings = [[5.4, .55, .25], [4.6, -.75, .7], [6.1, .2, -1.05]]
  const ringNormal = new T.Vector3(), ringPoint = new T.Vector3(), tiltQ = new T.Quaternion(), euler = new T.Euler()
  for (const [radius, tiltX, tiltZ] of introRings) {
    tiltQ.setFromEuler(euler.set(tiltX, 0, tiltZ))
    const n = lite ? 420 : 1100
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + rng() * .01
      const spreadR = radius + (rng() + rng() - 1) * .22
      ringPoint.set(Math.cos(a) * spreadR, (rng() - .5) * .12, Math.sin(a) * spreadR).applyQuaternion(tiltQ)
      const big = rng() > .97
      introRows.push({ position: ringPoint.toArray(), color: tint(big ? '#ffffff' : '#cfdcf5', big ? 1.6 : .5 + rng() * .5), seed: rng(), size: big ? 9 : 1.2 + rng() * 2 })
    }
  }
  for (let i = 0; i < (lite ? 120 : 320); i++) {
    ringNormal.set(rng() - .5, rng() - .5, rng() - .5).normalize().multiplyScalar(Math.pow(rng(), 2) * .9)
    introRows.push({ position: ringNormal.toArray(), color: tint('#fff6e0', .8 + rng()), seed: rng(), size: 2 + rng() * 4 })
  }
  const introPoints = ringPoints(introRows)
  intro.add(introPoints)
  const introCore = makePoints([{ position: [0, 0, 0], drift: [0, 0, 0], color: tint('#fff4dc', 1.2), seed: .5, size: 150, kind: .8 }])
  intro.add(introCore)
  group.add(intro)

  const pointSets = [strandPoints, sparklePoints, discPoints, core, introCore]

  return {
    group,
    frame({ time, dt, spread, burstRadius, burstCore, floating, audio, pixels, reduce, assemble }) {
      for (const points of pointSets) {
        const u = points.material.uniforms
        u.time.value = time; u.pixels.value = pixels; u.audio.value = audio
        u.assemble.value = assemble
      }
      // The opening core and rings are not part of the swirl.
      core.material.uniforms.assemble.value = 1
      introCore.material.uniforms.assemble.value = 1
      for (const points of [strandPoints, sparklePoints]) {
        const u = points.material.uniforms
        u.spread.value = spread; u.floating.value = floating; u.burstRadius.value = burstRadius; u.burstCore.value = burstCore
      }
      discPoints.material.uniforms.floating.value = floating * .35
      if (!reduce) discGroup.rotation.y -= dt * .06

      // Opening rings: orbit, then collapse into the core as the swirl begins.
      const collapse = T.MathUtils.smoothstep(assemble, .1, .42)
      intro.visible = collapse < 1
      if (intro.visible) {
        intro.rotation.y = time * 1.1
        intro.rotation.x = Math.sin(time * .7) * .2
        intro.scale.setScalar(Math.max(.001, 1 - collapse * .92))
        introPoints.material.uniforms.time.value = time
        introPoints.material.uniforms.pixels.value = pixels
        introPoints.material.uniforms.fade.value = 1 - collapse
        const flash = Math.sin(collapse * Math.PI)
        introCore.material.uniforms.audio.value = flash * 2.5
        introCore.scale.setScalar(1 + flash * 1.5)
      }

      // Topper grows in once the strands have mostly arrived.
      const reveal = T.MathUtils.smoothstep(assemble, .62, .95) * (1 - floating)
      topper.visible = reveal > .01
      topper.scale.setScalar(Math.max(.001, reveal * (1 + audio * .15)))
      lamp.intensity = (4 + audio * 10) * reveal
      if (!reduce) rings.forEach((ring, i) => { ring.rotation.y = time * (.6 + i * .25) * (i % 2 ? -1 : 1) })
    },
    dispose() {
      group.traverse(object => { object.geometry?.dispose(); object.material?.dispose() })
    },
  }
}
