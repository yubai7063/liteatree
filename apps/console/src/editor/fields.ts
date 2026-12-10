// Names for the config text fields the server can flag on publish (422 sensitive_words, ARCHITECTURE §16.6).

export type Tab = 'theme' | 'scene' | 'tree' | 'text' | 'photos' | 'music' | 'site'

const TEXT: Record<string, string> = {
  'text.pageTitle': '页面标题',
  'text.name': '称呼',
  'text.message': '祝福语',
  'text.introText': '开场文字',
  'text.countdown.label': '纪念日文字',
  'text.countdown.suffix': '纪念日结尾',
}

export function fieldLabel(path: string): { label: string; tab: Tab } {
  if (TEXT[path]) return { label: TEXT[path]!, tab: 'text' }
  const photo = path.match(/^gallery\.photos\.(\d+)\.caption$/)
  if (photo) return { label: `第 ${Number(photo[1]) + 1} 张照片的说明`, tab: 'photos' }
  const track = path.match(/^audio\.tracks\.(\d+)\.title$/)
  if (track) return { label: `第 ${Number(track[1]) + 1} 首音乐的名字`, tab: 'music' }
  return { label: path, tab: 'text' }
}
