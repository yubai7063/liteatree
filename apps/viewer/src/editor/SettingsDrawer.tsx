import { useEffect, useRef, useState } from 'react'
import { Bookmark, CloudSnow, Gift, Images, Music, Palette, Sparkles, TreePine, Type, X, type LucideIcon } from 'lucide-react'
import type { TreeConfig } from '@tree/config'
import { DecorPane, MotionPane, ScenePane, ThemePane, TreePane } from './LookPanes'
import { MusicPane } from './MusicPane'
import { PhotosPane } from './PhotosPane'
import { PresetsPane } from './PresetsPane'
import { TextPane } from './TextPane'
import '../ui/base.css'
import './editor.css'
import './drawer.css'

export type SaveState = 'idle' | 'saving' | 'saved' | 'error'

type TabId = 'theme' | 'scene' | 'tree' | 'decor' | 'motion' | 'text' | 'photos' | 'music' | 'presets'

const TABS: { id: TabId; label: string; icon: LucideIcon }[] = [
  { id: 'theme', label: '主题', icon: Palette },
  { id: 'scene', label: '场景', icon: CloudSnow },
  { id: 'tree', label: '树身', icon: TreePine },
  { id: 'decor', label: '装饰', icon: Gift },
  { id: 'motion', label: '动效', icon: Sparkles },
  { id: 'text', label: '文字', icon: Type },
  { id: 'photos', label: '相册', icon: Images },
  { id: 'music', label: '音乐', icon: Music },
  { id: 'presets', label: '方案', icon: Bookmark },
]

export function SettingsDrawer({
  config,
  edit,
  onApplyPreset,
  saveState,
  onRetrySave,
  onRemoveMedia,
  onClose,
  onReplayOpening,
}: {
  config: TreeConfig
  edit: (update: (c: TreeConfig) => TreeConfig) => void
  onApplyPreset: (next: TreeConfig) => void
  saveState: SaveState
  onRetrySave: () => void
  onRemoveMedia: (assetId: string) => void
  onClose: () => void
  onReplayOpening: () => void
}) {
  const [tab, setTab] = useState<TabId>('theme')
  const paneRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    paneRef.current?.scrollTo({ top: 0 })
  }, [tab])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <aside className="settings-drawer editor" aria-label="装扮设置">
      <header className="drawer-top">
        <h2 className="drawer-title">装扮圣诞树</h2>
        <span className="grow" />
        {saveState === 'saving' && <span className="save">保存中…</span>}
        {saveState === 'saved' && <span className="save">已自动保存</span>}
        {saveState === 'error' && (
          <button type="button" className="save bad" onClick={onRetrySave}>
            保存失败 · 点此重试
          </button>
        )}
        <button type="button" className="drawer-close" aria-label="关闭设置" onClick={onClose}>
          <X size={17} />
        </button>
      </header>
      <div className="panel">
        <nav className="tabs" role="tablist" aria-label="设置分组">
          {TABS.map(t => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={'tab-' + t.id}
              aria-selected={tab === t.id}
              aria-controls="drawer-pane"
              onClick={() => setTab(t.id)}
            >
              <t.icon className="ico l" aria-hidden />
              {t.label}
            </button>
          ))}
        </nav>
        <div className="pane" id="drawer-pane" role="tabpanel" aria-labelledby={'tab-' + tab} ref={paneRef}>
          {tab === 'theme' && <ThemePane config={config} edit={edit} />}
          {tab === 'scene' && <ScenePane config={config} edit={edit} />}
          {tab === 'tree' && <TreePane config={config} edit={edit} />}
          {tab === 'decor' && <DecorPane config={config} edit={edit} />}
          {tab === 'motion' && <MotionPane config={config} edit={edit} onReplayOpening={onReplayOpening} />}
          {tab === 'text' && <TextPane config={config} edit={edit} />}
          {tab === 'photos' && <PhotosPane config={config} edit={edit} onRemoved={onRemoveMedia} />}
          {tab === 'music' && <MusicPane config={config} edit={edit} onRemoved={onRemoveMedia} />}
          {tab === 'presets' && <PresetsPane config={config} onApplyConfig={onApplyPreset} />}
        </div>
      </div>
    </aside>
  )
}
