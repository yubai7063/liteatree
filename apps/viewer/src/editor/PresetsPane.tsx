import { useEffect, useState, type FormEvent } from 'react'
import { Bookmark, BookmarkPlus, Check, Trash2 } from 'lucide-react'
import { THEME_LABELS, type TreeConfig } from '@tree/config'
import { ApiError } from '../api'
import { Msg } from '../ui/kit'
import {
  applyPreset,
  deletePreset,
  listPresets,
  MAX_PRESET_NAME,
  MAX_PRESETS,
  savePreset,
  type ConfigPreset,
} from './presets'

function formatSavedTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const month = date.getMonth() + 1
  const day = date.getDate()
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  return `${month}月${day}日 ${hour}:${minute}`
}

export function PresetsPane({
  config,
  onApplyConfig,
}: {
  config: TreeConfig
  onApplyConfig: (next: TreeConfig) => void
}) {
  const [presets, setPresets] = useState<ConfigPreset[]>([])
  const [loading, setLoading] = useState(true)
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [applyingId, setApplyingId] = useState<string | null>(null)
  const [appliedId, setAppliedId] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ tone: 'ok' | 'warn' | 'bad'; text: string } | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    listPresets()
      .then(list => {
        if (!cancelled) setPresets(list)
      })
      .catch(() => {
        if (!cancelled) setNotice({ tone: 'bad', text: '读取配置方案失败，请稍后重试。' })
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [])

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setNotice({ tone: 'warn', text: '请先输入方案名称。' })
      return
    }
    setNotice(null)
    setSaving(true)
    try {
      const saved = await savePreset(trimmed, config)
      setPresets(saved.presets)
      setAppliedId(saved.preset.id)
      setName('')
      setNotice({ tone: 'ok', text: `已保存方案「${saved.preset.name}」。` })
    } catch (err) {
      const text = err instanceof ApiError && err.code === 'preset_limit_exceeded'
        ? `最多可保存 ${MAX_PRESETS} 个方案，请先删除旧方案。`
        : err instanceof ApiError && err.code === 'invalid_preset_name'
          ? `方案名称需在 1 到 ${MAX_PRESET_NAME} 个字之间。`
          : '保存方案失败，请检查网络后再试。'
      setNotice({ tone: 'bad', text })
    } finally {
      setSaving(false)
    }
  }

  async function handleApply(preset: ConfigPreset) {
    setNotice(null)
    setConfirmDeleteId(null)
    setApplyingId(preset.id)
    try {
      const next = await applyPreset(preset)
      onApplyConfig(next)
      setAppliedId(preset.id)
      setNotice({ tone: 'ok', text: `已切换到方案「${preset.name}」。` })
    } catch {
      setNotice({ tone: 'bad', text: `应用方案「${preset.name}」失败，请稍后重试。` })
    } finally {
      setApplyingId(null)
    }
  }

  async function handleDelete(preset: ConfigPreset) {
    setNotice(null)
    setDeletingId(preset.id)
    try {
      const next = await deletePreset(preset.id)
      setPresets(next)
      setConfirmDeleteId(null)
      if (appliedId === preset.id) setAppliedId(null)
      setNotice({ tone: 'ok', text: `已删除方案「${preset.name}」。` })
    } catch {
      setNotice({ tone: 'bad', text: `删除方案「${preset.name}」失败，请稍后重试。` })
    } finally {
      setDeletingId(null)
    }
  }

  const full = presets.length >= MAX_PRESETS

  return (
    <>
      <h3>配置方案</h3>
      <p className="lede">把当前装扮保存为命名方案，随时一键切换不同风格。</p>

      <section className="grp">
        <h4>保存当前配置</h4>
        <form className="preset-form" onSubmit={handleSave}>
          <div className="field">
            <label htmlFor="preset-name">方案名称</label>
            <div className="preset-input-row">
              <input
                id="preset-name"
                className="input"
                maxLength={MAX_PRESET_NAME}
                placeholder="例如：平安夜暖金、极光雪景"
                value={name}
                disabled={saving || full}
                onChange={e => setName(e.target.value)}
              />
              <button
                type="submit"
                className="btn primary"
                disabled={saving || full || !name.trim()}
              >
                <BookmarkPlus className="ico s" aria-hidden />
                {saving ? '保存中…' : '保存方案'}
              </button>
            </div>
            <span className="hint">
              {full
                ? `已达到 ${MAX_PRESETS} 个方案上限，删除旧方案后可继续保存。`
                : '将保存当前主题、场景、树身、装饰、动效、文字、相册与音乐配置。'}
            </span>
          </div>
        </form>
        {notice && <Msg tone={notice.tone}>{notice.text}</Msg>}
      </section>

      <section className="grp">
        <div className="row">
          <h4>已保存方案</h4>
          <span className="hint num">{presets.length} / {MAX_PRESETS}</span>
        </div>
        {loading ? (
          <p className="empty">正在读取已保存方案…</p>
        ) : presets.length === 0 ? (
          <p className="empty">
            <Bookmark className="ico" aria-hidden />
            还没有保存的方案，在上方输入名称即可保存当前配置。
          </p>
        ) : (
          <div className="preset-list">
            {presets.map(preset => {
              const isApplied = appliedId === preset.id
              const isApplying = applyingId === preset.id
              const isDeleting = deletingId === preset.id
              const isConfirming = confirmDeleteId === preset.id
              const themeLabel = THEME_LABELS[preset.config.theme] ?? preset.config.theme
              const timeLabel = formatSavedTime(preset.updatedAt)
              return (
                <div className={'preset-item' + (isApplied ? ' is-active' : '')} key={preset.id}>
                  <div className="preset-main">
                    <div className="preset-head">
                      <strong className="preset-name">{preset.name}</strong>
                      {isApplied && (
                        <span className="badge ok">
                          <Check className="ico s" aria-hidden />
                          已应用
                        </span>
                      )}
                    </div>
                    <span className="preset-meta num">
                      {themeLabel}{timeLabel ? ` · ${timeLabel}` : ''}
                    </span>
                  </div>
                  <div className="preset-actions">
                    <button
                      type="button"
                      className={'btn sm' + (isApplied ? '' : ' primary')}
                      disabled={Boolean(applyingId) || Boolean(deletingId)}
                      onClick={() => handleApply(preset)}
                    >
                      {isApplying ? '应用中…' : '应用'}
                    </button>
                    <button
                      type="button"
                      className="btn quiet sm preset-del"
                      aria-label={`删除方案「${preset.name}」`}
                      disabled={Boolean(applyingId) || Boolean(deletingId)}
                      onClick={() => setConfirmDeleteId(isConfirming ? null : preset.id)}
                    >
                      <Trash2 className="ico s" aria-hidden />
                    </button>
                  </div>
                  {isConfirming && (
                    <div className="preset-confirm">
                      <span>确定删除「{preset.name}」？</span>
                      <button
                        type="button"
                        className="btn quiet sm"
                        disabled={isDeleting}
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        className="btn danger sm"
                        disabled={isDeleting}
                        onClick={() => handleDelete(preset)}
                      >
                        {isDeleting ? '删除中…' : '删除'}
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>
    </>
  )
}
