import type { TreeConfig } from './schema'

// Sensitive-word matching (ARCHITECTURE §16.6: block on hit). The list itself lives server-side.

/** Lowercase, NFKC (full-width → half-width), and drop whitespace and punctuation people insert to dodge filters. */
export const normalizeForMatch = (text: string) =>
  text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '')

/** Returns the words that occur in text. Words are matched after the same normalization. */
export function findSensitive(text: string, words: readonly string[]): string[] {
  const haystack = normalizeForMatch(text)
  if (!haystack) return []
  return words.filter(word => {
    const needle = normalizeForMatch(word)
    return needle !== '' && haystack.includes(needle)
  })
}

/** Every visitor-facing text field of a config, keyed by a stable path the console can point at. */
export function configTexts(config: TreeConfig): [field: string, text: string][] {
  const { text, gallery, audio } = config
  return [
    ['text.pageTitle', text.pageTitle],
    ['text.name', text.name],
    ['text.message', text.message],
    ['text.introText', text.introText],
    ['text.countdown.label', text.countdown.label],
    ['text.countdown.suffix', text.countdown.suffix],
    ...gallery.photos.map((p, i): [string, string] => [`gallery.photos.${i}.caption`, p.caption]),
    ...audio.tracks.map((t, i): [string, string] => [`audio.tracks.${i}.title`, t.title]),
  ]
}
