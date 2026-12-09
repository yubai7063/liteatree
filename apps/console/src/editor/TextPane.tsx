import type { TreeConfig } from '@tree/config'
import { Seg, Switch } from '../ui/kit'

type Edit = (update: (c: TreeConfig) => TreeConfig) => void

/** Schema limits (packages/config schema.ts). */
const MAX = { pageTitle: 40, name: 24, message: 120, introText: 40, label: 20 }

/** Countdown target stored as midnight in UTC+8 (ARCHITECTURE §8: ISO datetime with offset). */
const toTarget = (date: string) => `${date}T00:00:00+08:00`
const fromTarget = (target: string) => (target === 'christmas' ? '' : target.slice(0, 10))

function nextChristmasEve() {
  const now = new Date()
  const year = now.getMonth() === 11 && now.getDate() > 25 ? now.getFullYear() + 1 : now.getFullYear()
  return `${year}-12-24`
}

export function TextPane({ config, edit, flagged }: { config: TreeConfig; edit: Edit; flagged: Set<string> }) {
  const { text } = config
  const set = (patch: Partial<TreeConfig['text']>) => edit(c => ({ ...c, text: { ...c.text, ...patch } }))
  const setCountdown = (patch: Partial<TreeConfig['text']['countdown']>) =>
    edit(c => ({ ...c, text: { ...c.text, countdown: { ...c.text.countdown, ...patch } } }))
  const custom = text.countdown.target !== 'christmas'
  const bad = (path: string) => (flagged.has(path) ? ' is-bad' : '')

  return <>
    <h3>文字</h3>
    <p className="lede">访客打开页面时看到的话。</p>
    <section className="grp">
      <div className="field">
        <label htmlFor="t1">页面标题</label>
        <input id="t1" className={'input' + bad('text.pageTitle')} maxLength={MAX.pageTitle} value={text.pageTitle} onChange={e => set({ pageTitle: e.target.value })} />
        <span className="hint">也会显示在浏览器标签和微信分享卡片上。</span>
      </div>
      <div className="field">
        <label htmlFor="t2">称呼</label>
        <input id="t2" className={'input' + bad('text.name')} maxLength={MAX.name} value={text.name} placeholder="比如：小雨" onChange={e => set({ name: e.target.value })} />
        <span className="hint">会加粗显示在祝福语前面，不填就只显示祝福语。</span>
      </div>
      <div className="field">
        <label htmlFor="t3">祝福语</label>
        <textarea id="t3" className={'textarea' + bad('text.message')} maxLength={MAX.message} value={text.message} onChange={e => set({ message: e.target.value })} />
        <span className="hint num">{text.message.length} / {MAX.message}</span>
      </div>
      <div className="field">
        <label htmlFor="t4">开场文字</label>
        <input id="t4" className={'input' + bad('text.introText')} maxLength={MAX.introText} value={text.introText} onChange={e => set({ introText: e.target.value })} />
        <span className="hint">访客要先轻点开场页，页面和音乐才会出现。</span>
      </div>
    </section>
    <section className="grp">
      <h4>倒计时</h4>
      <div className="row">
        <div className="t"><span>显示倒计时</span><span className="hint">可以倒数到圣诞节，也可以换成你们的纪念日。</span></div>
        <Switch label="显示倒计时" checked={text.countdown.enabled} onChange={enabled => setCountdown({ enabled })} />
      </div>
      {text.countdown.enabled && <>
        <Seg label="倒数到" value={custom ? 'custom' : 'christmas'}
          onChange={v => setCountdown(v === 'christmas'
            ? { target: 'christmas', label: '距离圣诞节' }
            : { target: toTarget(nextChristmasEve()), label: text.countdown.label === '距离圣诞节' ? '距离纪念日' : text.countdown.label })}
          options={[{ value: 'christmas', label: '圣诞节' }, { value: 'custom', label: '自定义日期' }]} />
        {custom && (
          <div className="two">
            <div className="field">
              <label htmlFor="cd-date">日期</label>
              <input id="cd-date" className="input num" type="date" value={fromTarget(text.countdown.target)}
                onChange={e => e.target.value && setCountdown({ target: toTarget(e.target.value) })} />
            </div>
            <div className="field">
              <label htmlFor="cd-label">倒计时标题</label>
              <input id="cd-label" className={'input' + bad('text.countdown.label')} maxLength={MAX.label} value={text.countdown.label}
                onChange={e => setCountdown({ label: e.target.value })} />
            </div>
          </div>
        )}
      </>}
    </section>
  </>
}
