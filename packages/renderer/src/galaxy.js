import * as T from 'three'
import { random } from './random'
import { stardustShares } from '@tree/config/stardust'

// 鎏金星河 (theme 'galaxy-dream'): the stardust drawn as a tree of swirling light strands, over a blue-and-gold
// galaxy disc. Only the stardust differs from the other themes: needles, garland, ornaments and topper (its orbit
// rings are TOPPERS.orbit) come from tree.js, which also animates `dust` exactly like the classic stardust.
// Colours follow the stardust settings: the strands are the primary, the tip sparkles split by the
// coloured-stardust shares (stardustShares).

const TAU = Math.PI * 2
const BURST_POINTS = 10000

// Portrait framing outline (scene.js portraitFit), in tree space: the orbit rings' top (topper at startY+height+.57
// = 8.17, rings up to 1.15 across plus the core's glow), the disc rim's lowest front edge and its left and right
// sides (rim radius 7.2 ± 1.1 on y = startY-.42; the disc turns, so its z squash of .92 does not hold).
// The loose dust beyond the rim may fall off screen.
export const GALAXY_FIT_POINTS = [[0, 9.5, 0], [0, -6.1, 8.1], [-8.1, -6.1, 0], [8.1, -6.1, 0]]

/**
 * helpers: { makePoints, introTarget, burstTarget, widthAt, startY, height } from tree.js
 * settings: tree.js settings (strands, primary, accent, primaryEnabled, primaryBrightness, accentEnabled,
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
  const total = settings.strands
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

  return {
    group,
    dust: [strandPoints, sparklePoints],
    // The burst ball was tuned for up to 10000 points; denser trees dim in it (amount 0..1) so it doesn't white out.
    burst(amount) { strandPoints.material.uniforms.fade.value = 1 + (Math.min(1, BURST_POINTS / total) - 1) * amount },
    // turn: auto-rotation is on. reveal: the opening's fade-in (1 = shown).
    frame({ time, dt, audio, pixels, turn, assemble, reveal }) {
      const u = discPoints.material.uniforms
      u.time.value = time; u.pixels.value = pixels; u.audio.value = audio
      u.assemble.value = assemble; u.fade.value = reveal
      if (turn) discGroup.rotation.y -= dt * .06
    },
    dispose() {
      group.traverse(object => { object.geometry?.dispose(); object.material?.dispose() })
    },
  }
}
