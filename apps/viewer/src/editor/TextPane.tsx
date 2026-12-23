import type { TextFont, TreeConfig } from '@tree/config'
import { Seg, Switch } from '../ui/kit'

type Edit = (update: (c: TreeConfig) => TreeConfig) => void

/** Schema limits (packages/config schema.ts). */
const MAX = { pageTitle: 40, name: 24, message: 120, label: 20, suffix: 6 }

const FONT_OPTIONS: { value: TextFont; label: string }[] = [
  { value: 'sans', label: '黑体' },
  { value: 'serif', label: '宋体' },
  { value: 'kai', label: '楷体' },
  { value: 'brush', label: '毛笔' },
  { value: 'hand', label: '手绘' },
]

type Counter = TreeConfig['text']['countdown']

/** Counter dates are entered and stored as Beijing time (UTC+8), to the minute (ARCHITECTURE §8: ISO datetime with offset). */
const toTarget = (date: string, time = '00:00') => `${date}T${time}:00+08:00`
const beijing = (iso: string) => new Date(new Date(iso).getTime() + 8 * 3600_000).toISOString()
const fromTarget = (target: string) => (target === 'christmas' ? { date: '', time: '00:00' } : { date: beijing(target).slice(0, 10), time: beijing(target).slice(11, 16) })
const today = () => beijing(new Date().toISOString()).slice(0, 10)

function nextChristmasEve() {
  const now = new Date()
  const year = now.getMonth() === 11 && now.getDate() > 25 ? now.getFullYear() + 1 : now.getFullYear()
  return `${year}-12-24`
}

const DEFAULT_LABEL = { christmas: '距离圣诞节', custom: '距离纪念日', elapsed: '我们已经在一起' }
const isDefaultLabel = (label: string) => label === '' || Object.values(DEFAULT_LABEL).includes(label)

/** Switching modes swaps in the other mode's default wording, unless the buyer wrote their own. */
function switchMode(counter: Counter, mode: Counter['mode']): Counter {
  const future = counter.target !== 'christmas' && new Date(counter.target).getTime() > Date.now()
  if (mode === 'elapsed') {
    // A past date to start from: keep one already entered, else the same day a year ago.
    const target = counter.target !== 'christmas' && !future ? counter.target : toTarget(`${Number(today().slice(0, 4)) - 1}${today().slice(4)}`)
    return { ...counter, mode, target,
      label: isDefaultLabel(counter.label) ? DEFAULT_LABEL.elapsed : counter.label,
      suffix: counter.suffix || '啦' }
  }
  const target = future ? counter.target : 'christmas'
  return { ...counter, mode, target,
    label: isDefaultLabel(counter.label) ? DEFAULT_LABEL[target === 'christmas' ? 'christmas' : 'custom'] : counter.label }
}

/** What the viewer shows right now, as one line (the console hint). */
function sample(counter: Counter) {
  const start = new Date(counter.target).getTime(), now = Date.now()
  const seconds = Math.max(0, Math.floor((now - start) / 1000)), days = Math.floor(seconds / 86400)
  let value = `${days} 天`
  if (counter.units === 'years') {
    const from = new Date(start), to = new Date(now)
    let years = to.getFullYear() - from.getFullYear()
    const at = (y: number) => { const d = new Date(from); d.setFullYear(from.getFullYear() + y); return d }
    if (at(years) > to) years--
    years = Math.max(0, years)
    const rest = Math.floor((now - at(years).getTime()) / 86400_000)
    value = (years ? `${years} 年 ` : '') + `${Math.max(0, rest)} 天`
  } else if (counter.units === 'clock') {
    value = `${days} 天 ${Math.floor(seconds / 3600) % 24} 时 ${Math.floor(seconds / 60) % 60} 分 ${seconds % 60} 秒`
    return `${counter.label} ${value}`.trim()
  }
  return `${counter.label} ${value}${counter.suffix}`.trim()
}

export function TextPane({ config, edit }: { config: TreeConfig; edit: Edit }) {
  const { text } = config
  const set = (patch: Partial<TreeConfig['text']>) => edit(c => ({ ...c, text: { ...c.text, ...patch } }))
  const counter = text.countdown
  const setCounter = (update: (counter: Counter) => Counter) =>
    edit(c => ({ ...c, text: { ...c.text, countdown: update(c.text.countdown) } }))
  const setCountdown = (patch: Partial<Counter>) => setCounter(c => ({ ...c, ...patch }))
  const elapsed = counter.mode === 'elapsed'
  const custom = counter.target !== 'christmas'
  const when = fromTarget(counter.target)
  const bad = (_path: string) => ''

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
      <div className="field"><span className="label">字体</span>
        <Seg label="字体" value={text.font} onChange={font => set({ font })} options={FONT_OPTIONS} />
        <span className="hint">用于称呼、祝福语和中文标题，英文标题不变。</span>
      </div>
    </section>
    <section className="grp">
      <h4>纪念日</h4>
      <div className="row">
        <div className="t"><span>显示纪念日</span><span className="hint">倒数到圣诞节或某一天，也可以记下从某一天起已经过了多久。</span></div>
        <Switch label="显示纪念日" checked={counter.enabled} onChange={enabled => setCountdown({ enabled })} />
      </div>
      {counter.enabled && <>
        <div className="field"><span className="label">方式</span>
          <Seg label="方式" value={counter.mode} onChange={mode => setCounter(c => switchMode(c, mode))}
            options={[{ value: 'countdown', label: '倒计时' }, { value: 'elapsed', label: '正计时' }]} />
          <span className="hint">{elapsed ? '从某一天起已经过了多久，比如在一起的日子。' : '还剩多少天、时、分、秒。'}</span>
        </div>
        {!elapsed && <div className="field"><span className="label">倒数到</span>
          <Seg label="倒数到" value={custom ? 'custom' : 'christmas'}
            onChange={v => setCountdown(v === 'christmas'
              ? { target: 'christmas', label: counter.label === DEFAULT_LABEL.custom ? DEFAULT_LABEL.christmas : counter.label }
              : { target: toTarget(nextChristmasEve()), label: counter.label === DEFAULT_LABEL.christmas ? DEFAULT_LABEL.custom : counter.label })}
            options={[{ value: 'christmas', label: '圣诞节' }, { value: 'custom', label: '自定义日期' }]} />
        </div>}
        {(custom || elapsed) && (
          <div className="two">
            <div className="field">
              <label htmlFor="cd-date">{elapsed ? '从哪天开始' : '日期'}</label>
              <input id="cd-date" className="input num" type="date" value={when.date} max={elapsed ? today() : undefined}
                onChange={e => e.target.value && setCountdown({ target: toTarget(e.target.value, when.time) })} />
            </div>
            <div className="field">
              <label htmlFor="cd-time">时间</label>
              <input id="cd-time" className="input num" type="time" step={60} value={when.time}
                onChange={e => e.target.value && setCountdown({ target: toTarget(when.date, e.target.value.slice(0, 5)) })} />
            </div>
          </div>
        )}
        {(custom || elapsed) && <span className="hint">按北京时间计算。</span>}
        {elapsed ? <>
          <div className="field"><span className="label">显示</span>
            <Seg label="显示" value={counter.units} onChange={units => setCountdown({ units })}
              options={[{ value: 'days', label: '天数' }, { value: 'years', label: '年和天' }, { value: 'clock', label: '天时分秒' }]} />
          </div>
          <div className="two">
            <div className="field">
              <label htmlFor="cd-label">前面的话</label>
              <input id="cd-label" className={'input' + bad('text.countdown.label')} maxLength={MAX.label} value={counter.label}
                placeholder={DEFAULT_LABEL.elapsed} onChange={e => setCountdown({ label: e.target.value })} />
            </div>
            {counter.units !== 'clock' && <div className="field">
              <label htmlFor="cd-suffix">结尾</label>
              <input id="cd-suffix" className={'input' + bad('text.countdown.suffix')} maxLength={MAX.suffix} value={counter.suffix}
                placeholder="比如：啦" onChange={e => setCountdown({ suffix: e.target.value })} />
            </div>}
          </div>
          <span className="hint">访客现在会看到：{sample(counter)}</span>
        </> : custom && (
          <div className="field">
            <label htmlFor="cd-label">标题</label>
            <input id="cd-label" className={'input' + bad('text.countdown.label')} maxLength={MAX.label} value={counter.label}
              onChange={e => setCountdown({ label: e.target.value })} />
          </div>
        )}
      </>}
    </section>
  </>
}
