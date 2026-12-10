/**
 * How the tree's stardust splits between its four tints. The primary and the accent take their shares when
 * switched on (the accent is clipped so the two never pass 100%); what is left goes to warm white and pale
 * blue at the upstream 12:8. With both off the stardust is only warm white and pale blue.
 * Upstream was primary 62%, accent 18%, warm white 12%, pale blue 8%.
 */
export function stardustShares(tree: { primaryEnabled: boolean; primaryShare: number; accentEnabled: boolean; accentShare: number }) {
  const primary = tree.primaryEnabled ? Math.min(1, Math.max(0, tree.primaryShare)) : 0
  const accent = tree.accentEnabled ? Math.min(1 - primary, Math.max(0, tree.accentShare)) : 0
  const rest = 1 - primary - accent
  return { primary, accent, white: rest * 0.6, blue: rest * 0.4 }
}
