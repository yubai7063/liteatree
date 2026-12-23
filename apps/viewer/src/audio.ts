export interface BuiltinTrack {
  assetId: string
  slug: string
  title: string
  file: string
  hint: string
}

export const BUILTIN_TRACKS: readonly BuiltinTrack[] = [
  {
    assetId: 'default',
    slug: 'silent-night',
    title: 'Silent Night · 八音盒',
    file: 'audio/silent-night-music-box.mp3',
    hint: '内置默认 · 安静八音盒',
  },
  {
    assetId: 'builtin:last-christmas-oshio',
    slug: 'last-christmas',
    title: 'Last Christmas · 押尾桑指弹',
    file: 'audio/last-christmas-oshio.m4a',
    hint: '15s 打板爆发 · 圣诞指弹',
  },
  {
    assetId: 'builtin:christmas-medley-sungha',
    slug: 'christmas-medley',
    title: 'Christmas Medley · 郑晟河指弹',
    file: 'audio/christmas-medley-sungha.m4a',
    hint: '4s 进主旋律 · 15s 泛音展开',
  },
  {
    assetId: 'builtin:winter-kishibe',
    slug: 'winter',
    title: 'Winter · 岸部真明指弹',
    file: 'audio/winter-kishibe.m4a',
    hint: '15s 静雪转流淌 · 冬日治愈',
  },
  {
    assetId: 'builtin:like-a-star',
    slug: 'like-a-star',
    title: 'Like A Star · 金永所指弹',
    file: 'audio/like-a-star.m4a',
    hint: '15s 小星星泛音转打板爆发',
  },
]

const BY_ID = new Map(BUILTIN_TRACKS.map(track => [track.assetId, track]))

export const getBuiltinTrack = (assetId: string) => BY_ID.get(assetId)

export const isBuiltinTrack = (assetId: string) => BY_ID.has(assetId)

export const findBuiltinTrackBySlug = (slug: string | null) => {
  if (!slug) return undefined
  const key = slug.trim().toLowerCase()
  return BUILTIN_TRACKS.find(track => track.slug === key || track.assetId === key)
}

export const trackUrl = (track: { assetId: string }) => {
  const builtin = BY_ID.get(track.assetId)
  if (builtin) return `${import.meta.env.BASE_URL}${builtin.file}`
  return `/media/${encodeURIComponent(track.assetId)}/audio`
}
