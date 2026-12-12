import { useState } from 'react'
import { Check, Heart, Palette, Snowflake, Star } from 'lucide-react'
import { applyTheme, LIMITS, THEME_LABELS, THEMES, type ThemeId, type TreeConfig } from '@tree/config'
import auroraPeaks from '@tree/ui/assets/tree-desktop.webp'
import starryNight from '@tree/ui/assets/theme-starry-night.webp'
import twilightTown from '@tree/ui/assets/theme-twilight-town.webp'
import goldenCandle from '@tree/ui/assets/theme-golden-candle.webp'
import galaxyDream from '@tree/ui/assets/theme-galaxy-dream.jpg'
import { Dialog, Seg, Switch } from '../ui/kit'
import { accents, boxColors, primaries, same, SKY_ACCENT_LABEL, skyAccents, type Swatch } from './palettes'

type Edit = (update: (c: TreeConfig) => TreeConfig) => void
interface PaneProps { config: TreeConfig; edit: Edit }

const THEME_IMAGES: Record<ThemeId, string> = {
  'aurora-peaks': auroraPeaks, 'starry-night': starryNight, 'twilight-town': twilightTown, 'golden-candle': goldenCandle, 'galaxy-dream': galaxyDream,
}

export function ThemePane({ config, edit }: PaneProps) {
  const [asking, setAsking] = useState<ThemeId | null>(null)
  return <>
    <h3>主题</h3>
    <p className="lede">先选一套主题，再到其他分组里微调。切换主题会重置场景和颜色。</p>
    <div className="themes">
      {THEMES.map(theme => (
        <button type="button" className="theme" key={theme} aria-pressed={config.theme === theme}
          onClick={() => theme !== config.theme && setAsking(theme)}>
          <div style={{ backgroundImage: `url(${THEME_IMAGES[theme]})` }} className={theme === 'aurora-peaks' ? 'crop' : ''} />
          <span>{THEME_LABELS[theme]}{config.theme === theme && <Check className="ico s" aria-hidden />}</span>
        </button>
      ))}
    </div>
    {asking && (
      <Dialog onClose={() => setAsking(null)} labelledBy="theme-q">
        <div className="head">
          <span className="ic warn"><Palette className="ico" aria-hidden /></span>
          <div><h2 id="theme-q">换成「{THEME_LABELS[asking]}」？</h2>
            <p>天空、远景、树和装饰的颜色会换成这套主题的样子，之前在「场景」和「树与装饰」里的调整会被重置。文字、照片和音乐不受影响。</p></div>
        </div>
        <div className="actions">
          <button type="button" className="btn quiet" onClick={() => setAsking(null)}>取消</button>
          <button type="button" className="btn primary" autoFocus onClick={() => { edit(c => applyTheme(c, asking)); setAsking(null) }}>换主题</button>
        </div>
      </Dialog>
    )}
  </>
}

function Swatches<T>({ label, list, value, onChange }: { label: string; list: Swatch<T>[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="field">
      <span className="label" id={'sw-' + label}>{label}</span>
      <div className="swatches" role="group" aria-labelledby={'sw-' + label}>
        {list.map(s => (
          <button type="button" key={s.label} className="sw" style={{ background: s.css }} aria-label={s.label} title={s.label}
            aria-pressed={same(s.value, value)} onClick={() => onChange(s.value)} />
        ))}
      </div>
    </div>
  )
}

function Range({ label, value, min, max, step, display, onChange }: {
  label: string; value: number; min: number; max: number; step: number; display: string; onChange: (v: number) => void
}) {
  const id = 'r-' + label
  return (
    <div className="range">
      <label className="label" htmlFor={id}>{label}</label>
      <output htmlFor={id} className="num">{display}</output>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} />
    </div>
  )
}

const level = (v: number, names: string[]) => names[Math.min(names.length - 1, Math.floor(v * names.length))]!

export function ScenePane({ config, edit }: PaneProps) {
  const { sky, terrain, weather, effects } = config
  return <>
    <h3>场景</h3>
    <p className="lede">天空、远景和天气。</p>
    <section className="grp">
      <h4>天空</h4>
      <Seg label="天空类型" value={sky.type} onChange={type => edit(c => ({ ...c, sky: { ...c.sky, type } }))}
        options={[{ value: 'aurora', label: '极光' }, { value: 'starfield', label: '星空' }, { value: 'gradient', label: '渐变' }]} />
      <Swatches label={SKY_ACCENT_LABEL[sky.type]} list={skyAccents(config)} value={sky.colors.slice(2, 5)}
        onChange={([a, b, c3]) => edit(c => {
          const colors = [...c.sky.colors]
          colors[2] = a; colors[3] = b; colors[4] = c3
          return { ...c, sky: { ...c.sky, colors } }
        })} />
      <Range label="星星" value={sky.starDensity} min={0} max={1} step={0.05} display={level(sky.starDensity, ['稀疏', '适中', '繁密'])}
        onChange={starDensity => edit(c => ({ ...c, sky: { ...c.sky, starDensity } }))} />
    </section>
    <section className="grp">
      <h4>远景</h4>
      <Seg label="远景" value={terrain.type} onChange={type => edit(c => ({ ...c, terrain: { ...c.terrain, type } }))}
        options={[{ value: 'mountains', label: '雪山' }, { value: 'forest', label: '森林' }, { value: 'town', label: '小镇' }, { value: 'none', label: '无' }]} />
    </section>
    <section className="grp">
      <h4>天气与光效</h4>
      <Range label="雪量" value={weather.snow} min={0} max={1} step={0.05} display={weather.snow === 0 ? '不下雪' : level(weather.snow, ['小', '中', '大'])}
        onChange={snow => edit(c => ({ ...c, weather: { snow } }))} />
      <Range label="辉光" value={effects.bloom} min={0} max={1} step={0.01} display={effects.bloom === 0 ? '关' : level(effects.bloom, ['柔和', '明亮', '耀眼'])}
        onChange={bloom => edit(c => ({ ...c, effects: { ...c.effects, bloom } }))} />
    </section>
  </>
}

export function TreePane({ config, edit }: PaneProps) {
  const { tree, decor } = config
  const setTree = (patch: Partial<TreeConfig['tree']>) => edit(c => ({ ...c, tree: { ...c.tree, ...patch } }))
  const setDecor = (patch: Partial<TreeConfig['decor']>) => edit(c => ({ ...c, decor: { ...c.decor, ...patch } }))
  return <>
    <h3>树与装饰</h3>
    <p className="lede">改动会立刻出现在预览里。</p>
    <section className="grp">
      <h4>树</h4>
      <div className="two">
        <Swatches label="主色" list={primaries(config)} value={tree.primary} onChange={primary => setTree({ primary })} />
        <Swatches label="点缀色" list={accents(config)} value={tree.accent} onChange={accent => setTree({ accent })} />
      </div>
      <div className="field"><span className="label">针叶</span>
        <Seg label="针叶" value={tree.needles} onChange={needles => setTree({ needles })}
          options={[{ value: 'spruce', label: '云杉' }, { value: 'frost', label: '雪凇' }, { value: 'emerald', label: '翡翠' }]} />
      </div>
      <Range label="星尘密度" value={tree.particles} min={LIMITS.particles.min} max={LIMITS.particles.max} step={500}
        display={tree.particles.toLocaleString('en-US')} onChange={particles => setTree({ particles })} />
      <div className="field"><span className="label">树顶</span>
        <Seg label="树顶" value={tree.topper} onChange={topper => setTree({ topper })}
          options={[{ value: 'star', label: '星星', icon: Star }, { value: 'snowflake', label: '雪花', icon: Snowflake }, { value: 'heart', label: '爱心', icon: Heart }]} />
      </div>
    </section>
    <section className="grp">
      <h4>礼盒与彩球</h4>
      <Range label="礼盒数量" value={decor.boxes} min={LIMITS.ornaments.min} max={LIMITS.ornaments.max} step={10}
        display={String(decor.boxes)} onChange={boxes => setDecor({ boxes })} />
      <Range label="彩球数量" value={decor.bells} min={LIMITS.ornaments.min} max={LIMITS.ornaments.max} step={10}
        display={String(decor.bells)} onChange={bells => setDecor({ bells })} />
      <Swatches label="礼盒配色" list={boxColors(config)} value={decor.boxColors} onChange={boxColors => setDecor({ boxColors })} />
    </section>
    <section className="grp">
      <h4>灯串</h4>
      <Seg label="灯串" value={decor.garland} onChange={garland => setDecor({ garland })}
        options={[{ value: 'warm', label: '暖光' }, { value: 'candy', label: '糖果' }, { value: 'ice', label: '冰蓝' }]} />
    </section>
    <section className="grp">
      <h4>性能</h4>
      <div className="row">
        <div className="t"><span>轻量模式（Lite）</span><span className="hint">开启后减少粒子与后期泛光，老旧手机也能流畅查看。</span></div>
        <Switch label="轻量模式" checked={config.effects.lite} onChange={lite => edit(c => ({ ...c, effects: { ...c.effects, lite } }))} />
      </div>
    </section>
  </>
}
