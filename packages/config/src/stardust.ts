/**
 * How the tree's stardust splits between its four tints. Warm white and pale blue keep a fixed 20% (12% + 8%, the
 * upstream amounts); the other 80% is the coloured stardust, split between the primary and the accent by colorMix
 * (the primary's share; the accent takes the rest, so the two always add up to 100%). A colour that is switched off
 * hands its part to the other; with both off the stardust is only warm white and pale blue.
 * Upstream was primary 62%, accent 18%, warm white 12%, pale blue 8%.
 */
export const COLOURED_SHARE = 0.8

export function stardustShares(tree: { primaryEnabled: boolean; accentEnabled: boolean; colorMix: number }) {
  const mix = Math.min(1, Math.max(0, tree.colorMix))
  const primaryPart = tree.primaryEnabled ? (tree.accentEnabled ? mix : 1) : 0
  const accentPart = tree.accentEnabled ? (tree.primaryEnabled ? 1 - mix : 1) : 0
  const coloured = primaryPart + accentPart > 0 ? COLOURED_SHARE : 0
  const rest = 1 - coloured
  return { primary: coloured * primaryPart, accent: coloured * accentPart, white: rest * 0.6, blue: rest * 0.4 }
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * Data saved on 2026-12-10 before colorMix existed carried separate shares of the whole stardust:
 * tree.primaryShare (0..0.8) and tree.accentShare (0..0.6), the accent clipped to 1 − primary. Keep their ratio.
 * Data with only accentShare predates the primary controls: the primary then had 62/82 of the remainder.
 */
export function upgradeColorMix(raw: unknown): unknown {
  if (!isPlainObject(raw) || !isPlainObject(raw.tree)) return raw
  const { primaryShare, accentShare, ...tree } = raw.tree
  if (primaryShare === undefined && accentShare === undefined) return raw
  if (typeof tree.colorMix !== 'number') {
    const accent = typeof accentShare === 'number' ? Math.max(0, accentShare) : null
    const primary = typeof primaryShare === 'number' ? Math.max(0, primaryShare)
      : accent !== null ? 0.62 * (1 - accent) / 0.82 : null
    if (primary !== null && accent !== null) {
      const clipped = Math.min(accent, Math.max(0, 1 - primary))
      if (primary + clipped > 0) tree.colorMix = Math.round(primary / (primary + clipped) * 100) / 100
    }
  }
  return { ...raw, tree }
}
