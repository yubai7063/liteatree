import { describe, expect, it } from 'vitest'
import { THEMES, resolveConfig } from '@tree/config'
import { makeTree } from './tree'
import { treeSettings } from './scene'

const settings = theme => treeSettings(resolveConfig({ version: 2, theme }), true)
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
        if (theme === 'galaxy-dream') {
          // The galaxy replaces the needles and ornaments: none of the classic meshes render.
          expect(solid.every(mesh => !shown(mesh, tree.root))).toBe(true)
        } else {
          expect(solid.every(mesh => shown(mesh, tree.root))).toBe(true)
        }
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
