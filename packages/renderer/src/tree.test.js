import { describe, expect, it } from 'vitest'
import { THEMES, resolveConfig } from '@tree/config'
import { makeTree } from './tree'
import { treeSettings } from './scene'
import { openingAt, openingLength } from './opening'

const settings = (theme, overrides) => treeSettings(resolveConfig({ theme, ...overrides }), true)
// One settled frame: intro done, no burst; floating is 星光漂浮, spread the hold-to-bloom burst.
const frame = (tree, { spread = 0, floating = 0 } = {}) =>
  tree.frame({ time: 1, dt: 1 / 60, spread, floating, audio: 0, pixels: 1, reduce: true, assemble: 1 })

// Whether the object and every ancestor up to the tree root would render.
const shown = (object, root) => {
  for (let node = object; node && node !== root.parent; node = node.parent) if (!node.visible) return false
  return true
}
// The classic tree's meshes (needles, trunk, garland, topper, ornaments): the first child of the root.
const meshes = root => {
  const found = []
  root.children[0].traverse(node => { if (node.isMesh || node.isInstancedMesh) found.push(node) })
  return found
}

describe('makeTree theme switching', () => {
  const classic = THEMES.filter(theme => theme !== 'galaxy-dream')

  it.each(classic)('shows the whole classic tree after 鎏金星河 → %s', theme => {
    const tree = makeTree(true, settings('galaxy-dream'))
    frame(tree)
    tree.update(settings(theme))
    frame(tree)
    const solid = meshes(tree.root)
    expect(solid.length).toBeGreaterThan(3)
    for (const mesh of solid) expect(shown(mesh, tree.root)).toBe(true)
  })

  it('survives repeated switches in both directions', () => {
    const tree = makeTree(true, settings('aurora-peaks'))
    for (let round = 0; round < 3; round++) {
      for (const theme of ['galaxy-dream', ...classic, 'galaxy-dream']) {
        tree.update(settings(theme))
        frame(tree)
        const solid = meshes(tree.root)
        // 鎏金星河 starts without needles and garland; its orbit topper shows.
        const visible = solid.filter(mesh => shown(mesh, tree.root)).length
        if (theme === 'galaxy-dream') expect(visible).toBeLessThan(solid.length)
        else expect(visible).toBe(solid.length)
      }
    }
  })

  it('still dissolves and restores for 星光漂浮 and the burst after leaving 鎏金星河', () => {
    const tree = makeTree(true, settings('galaxy-dream'))
    frame(tree)
    tree.update(settings('starry-night'))
    frame(tree, { floating: 1, spread: 1 })
    const trunk = tree.root.children[0].children[0]
    expect(shown(trunk, tree.root)).toBe(false)
    frame(tree)
    expect(meshes(tree.root).every(mesh => shown(mesh, tree.root))).toBe(true)
  })
})

describe('decorations in every theme', () => {
  const part = (tree, i) => tree.root.children[0].children[i] // body: trunk, foliage, garland, topper, baubles, boxes
  const on = { tree: { needles: 'emerald', topper: 'heart' }, decor: { garland: 'candy', boxes: 60, bells: 60 } }
  const off = { tree: { needles: 'none', topper: 'orbit' }, decor: { garland: 'none', boxes: 0, bells: 0 } }

  it.each(THEMES)('%s shows and hides needles, garland, boxes and baubles', theme => {
    const tree = makeTree(true, settings(theme, on))
    const state = () => {
      const body = tree.root.children[0]
      const find = test => { let hit; body.traverse(node => { if (!hit && test(node)) hit = node }); return hit }
      return {
        trunk: shown(part(tree, 0), tree.root), needles: shown(part(tree, 1), tree.root), garland: shown(part(tree, 2), tree.root),
        ornaments: find(node => node.isInstancedMesh).count > 0,
        orbit: Boolean(find(node => node.geometry?.type === 'TorusGeometry' && !node.isInstancedMesh)),
      }
    }
    for (let round = 0; round < 2; round++) {
      tree.update(settings(theme, on)); frame(tree)
      expect(state()).toEqual({ trunk: true, needles: true, garland: true, ornaments: true, orbit: false })
      tree.update(settings(theme, off)); frame(tree)
      expect(state()).toEqual({ trunk: false, needles: false, garland: false, ornaments: false, orbit: true })
    }
  })

  it.each(THEMES)('%s plays the opening on its visible stardust and settles afterwards', theme => {
    const tree = makeTree(true, settings(theme))
    const dust = () => {
      const found = []
      tree.root.traverse(node => { if (node.isPoints && node.geometry.getAttribute('sphere')?.getW(0) === 1 && shown(node, tree.root)) found.push(node.material.uniforms) })
      return found
    }
    const play = opening => tree.frame({ time: 1, dt: 1 / 60, spread: 0, floating: 0, audio: 0, pixels: 1, reduce: false, assemble: 1, opening })
    play(openingAt(6))
    expect(dust().length).toBeGreaterThan(0)
    for (const u of dust()) { expect(u.gather.value).toBeLessThan(1); expect(u.spread.value).toBe(1) }
    play(null)
    for (const u of dust()) expect([u.gather.value, u.settle.value, u.spread.value]).toEqual([1, -9, 0])
  })

  it('auto-rotation off also stops the galaxy disc', () => {
    const still = { tree: { rotate: { enabled: false, speed: 0.4 } } }
    const tree = makeTree(true, settings('galaxy-dream', still))
    const turn = () => { let sum = 0; tree.root.traverse(node => { if (node.type === 'Group' && !tree.root.children[0].getObjectById(node.id)) sum += node.rotation.y }); return sum }
    const step = () => tree.frame({ time: 1, dt: 1, spread: 0, floating: 0, audio: 0, pixels: 1, reduce: false, assemble: 1 })
    step()
    expect(turn()).toBe(0)
    tree.update(settings('galaxy-dream'))
    step()
    expect(turn()).not.toBe(0)
  })
})

describe('鎏金星河 strands', () => {
  const strandUniforms = tree => tree.root.children.find(child => child.isGroup && child !== tree.root.children[0]).children[0]
  it('sets the body density, and dims a dense body only while it bursts', () => {
    const tree = makeTree(true, treeSettings(resolveConfig({ theme: 'galaxy-dream', tree: { strands: 9000 } }), false))
    const sparse = strandUniforms(tree).geometry.getAttribute('position').count
    tree.update(treeSettings(resolveConfig({ theme: 'galaxy-dream', tree: { strands: 40000 } }), false))
    const points = strandUniforms(tree)
    expect(points.geometry.getAttribute('position').count - sparse).toBeGreaterThan(30000)
    frame(tree)
    expect(points.material.uniforms.fade.value).toBe(1)
    frame(tree, { spread: 1 })
    expect(points.material.uniforms.fade.value).toBeCloseTo(0.25)
  })
})

describe('topper sketch', () => {
  it.each([['orbit', 3], ['star', 1]])('%s sketches %i outline(s) and removes them after the opening', (topper, count) => {
    const tree = makeTree(true, settings('galaxy-dream', { tree: { topper } }))
    const sketches = () => {
      let found = 0
      tree.root.traverse(node => { if (node.isPoints && node.geometry.getAttribute('order')) found++ })
      return found
    }
    const play = opening => tree.frame({ time: 1, dt: 1 / 60, spread: 0, floating: 0, audio: 0, pixels: 1, reduce: false, assemble: 1, opening })
    play(openingAt(3))
    expect(sketches()).toBe(count)
    play(null)
    expect(sketches()).toBe(0)
  })
})

describe('topper size', () => {
  it.each(['star', 'orbit'])('%s scales with its glow and stays on the tip', topper => {
    const tree = makeTree(true, settings('aurora-peaks', { tree: { topper } }))
    const group = () => tree.root.children[0].children.find(child => child.children.some(node => node.isPointLight))
    const glow = () => group().children.find(node => node.isPoints).material.uniforms.scale.value
    const tip = 7.6
    frame(tree)
    const rest = group().position.y - tip
    expect([group().scale.x, glow()]).toEqual([1, 1])
    tree.update(settings('aurora-peaks', { tree: { topper, topperSize: 2 } }))
    frame(tree)
    expect(group().scale.x).toBe(2)
    expect(glow()).toBeGreaterThan(1)
    expect(glow()).toBeLessThan(2)
    expect(group().position.y - tip).toBeCloseTo(rest * 2)
  })
})

describe('opening flight', () => {
  it('the topper drops, climbs at 80% and lands at its configured size', () => {
    const tree = makeTree(true, settings('aurora-peaks', { tree: { topperSize: 1.5 } }))
    const play = t => tree.frame({ time: 1, dt: 1 / 60, spread: 0, floating: 0, audio: 0, pixels: 1, reduce: false, assemble: 1, opening: t === null ? null : openingAt(t) })
    const topper = () => tree.root.children[0].children.find(child => child.children.some(node => node.isPointLight))
    const start = t => { for (let x = 0; x < 20; x += 0.01) if (openingAt(x).climb > t) return x }
    play(start(0))
    expect(topper().position.y).toBeLessThan(-4)
    expect(Math.hypot(topper().position.x, topper().position.z)).toBeGreaterThan(4)
    expect(topper().scale.x).toBeCloseTo(0.8, 2)
    // It goes from the drop into the climb without a stop, a jump in speed or a corner.
    const foot = start(0) - 0.01
    const step = t => { play(t); const from = topper().position.clone(); play(t + 0.05); return topper().position.clone().sub(from).multiplyScalar(20) }
    const before = step(foot - 0.06), after = step(foot + 0.02)
    expect(before.length()).toBeGreaterThan(3.5)
    expect(after.length() / before.length()).toBeGreaterThan(1)
    expect(after.length() / before.length()).toBeLessThan(1.35)
    expect(before.angleTo(after)).toBeLessThan(0.2)
    play(start(0.5))
    expect(topper().scale.x).toBeCloseTo(0.8, 2)
    play(openingLength(false) - 0.01)
    const landed = topper().position.clone()
    expect(topper().scale.x).toBeCloseTo(1.5)
    play(null)
    expect(topper().position.distanceTo(landed)).toBeLessThan(0.01)
  })
})
