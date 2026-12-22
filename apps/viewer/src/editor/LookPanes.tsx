import { useState, type ReactNode } from 'react'
import { Check, Heart, Orbit, Palette, Snowflake, Star } from 'lucide-react'
import {
  applySkyPreset, applyTheme, LIMITS, matchSkyPreset, moonPhase, SKY_PRESET_LABELS, SKY_PRESETS, THEME_LABELS, THEMES,
  type SkyConfig, type ThemeId, type TreeConfig,
} from '@tree/config'
import auroraPeaks from '@tree/ui/assets/tree-desktop.webp'
import starryNight from '@tree/ui/assets/theme-starry-night.webp'
import twilightTown from '@tree/ui/assets/theme-twilight-town.webp'
import goldenCandle from '@tree/ui/assets/theme-golden-candle.webp'
import galaxyDream from '@tree/ui/assets/theme-galaxy-dream.jpg'
import { Dialog, Seg, Switch } from '../ui/kit'
import { accents, bellColors, boxColors, primaries, same, skyLayerColors, starColors, type Swatch } from './palettes'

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
            <p>天空、远景、树和装饰的颜色会换成这套主题的样子，之前在「场景」「树身」「装饰」和「动效」里的调整会被重置。文字、照片和音乐不受影响。</p></div>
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

function Range({ label, value, min, max, step, display, onChange, disabled }: {
  label: string; value: number; min: number; max: number; step: number; display: string; onChange: (v: number) => void; disabled?: boolean
}) {
  const id = 'r-' + label
  return (
    <div className="range" data-disabled={disabled || undefined}>
      <label className="label" htmlFor={id}>{label}</label>
      <output htmlFor={id} className="num">{display}</output>
      <input id={id} type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={e => onChange(Number(e.target.value))} />
    </div>
  )
}

const level = (v: number, names: string[]) => names[Math.min(names.length - 1, Math.floor(v * names.length))]!

/** One sky layer: a switch, and its controls while it is on. */
function Layer({ title, hint, on, onToggle, children }: {
  title: string; hint?: string; on: boolean; onToggle?: (on: boolean) => void; children?: ReactNode
}) {
  return (
    <div className="layer">
      <div className="row">
        <div className="t"><span>{title}</span>{hint && <span className="hint">{hint}</span>}</div>
        {onToggle && <Switch label={title} checked={on} onChange={onToggle} />}
      </div>
      {on && children}
    </div>
  )
}

const MOON_NAMES = ['新月', '蛾眉月', '上弦月', '盈凸月', '满月', '亏凸月', '下弦月', '残月']
const moonName = ({ phase }: { phase: number }) => MOON_NAMES[Math.round(phase * 8) % 8]!
const tiltName = (t: number) => (t < 0.4 ? '左高右低' : t > 0.6 ? '左低右高' : '水平')
// Aurora tilt is level at 0.5 (renderer sky.js); the default 0.35 is the upstream gentle fall to the right.
const auroraTiltName = (t: number) => (t < 0.42 ? '左高右低' : t > 0.58 ? '左低右高' : '水平')
const STRENGTH = ['淡', '适中', '浓']

function SkyLayers({ config, edit }: PaneProps) {
  const { sky } = config
  const preset = matchSkyPreset(sky)
  const set = <K extends 'stars' | 'aurora' | 'milkyWay' | 'glow' | 'moon'>(key: K, patch: Partial<SkyConfig[K]>) =>
    edit(c => ({ ...c, sky: { ...c.sky, [key]: { ...(c.sky[key] as object), ...patch } } }))
  const range = <K extends 'stars' | 'aurora' | 'milkyWay' | 'glow'>(key: K, field: keyof SkyConfig[K] & string, label: string, display: (v: number) => string) => {
    const value = sky[key][field] as number
    return <Range label={label} value={value} min={0} max={1} step={0.01} display={display(value)}
      onChange={v => set(key, { [field]: v } as Partial<SkyConfig[K]>)} />
  }
  return <>
    <div className="field">
      <span className="label">预设{preset === null && <span className="hint">　已微调，选一个预设可以重新填入</span>}</span>
      <Seg label="天空预设" value={preset ?? 'custom'} onChange={id => edit(c => ({ ...c, sky: applySkyPreset(c.sky, id as typeof SKY_PRESETS[number]) }))}
        options={SKY_PRESETS.map(id => ({ value: id, label: SKY_PRESET_LABELS[id] }))} />
    </div>
    <Layer title="星星" on={sky.stars.enabled} onToggle={enabled => set('stars', { enabled })}>
      {range('stars', 'density', '数量', v => level(v, ['稀疏', '适中', '繁密', '满天']))}
      {range('stars', 'brightness', '亮度', v => level(v, ['暗淡', '柔和', '明亮', '耀眼']))}
      {range('stars', 'size', '大小', v => level(v, ['细小', '适中', '较大', '硕大']))}
      <Swatches label="星光颜色" list={starColors(config)} value={sky.stars.color} onChange={color => set('stars', { color })} />
      <div className="row">
        <div className="t"><span className="label">随机闪烁</span><span className="hint">每颗星按自己的节奏忽明忽暗</span></div>
        <Switch label="随机闪烁" checked={sky.stars.twinkle} onChange={twinkle => set('stars', { twinkle })} />
      </div>
      {sky.stars.twinkle && range('stars', 'twinkleSpeed', '闪烁频率', v => level(v, ['缓慢', '适中', '轻快']))}
    </Layer>
    <Layer title="极光" on={sky.aurora.enabled} onToggle={enabled => set('aurora', { enabled })}>
      <Swatches label="极光颜色" list={skyLayerColors(config, 'aurora')} value={sky.aurora.colors} onChange={colors => set('aurora', { colors })} />
      {range('aurora', 'intensity', '强度', v => level(v, STRENGTH))}
      {range('aurora', 'height', '高度', v => level(v, ['低', '中', '高']))}
      {range('aurora', 'tilt', '走向', auroraTiltName)}
    </Layer>
    <Layer title="银河" on={sky.milkyWay.enabled} onToggle={enabled => set('milkyWay', { enabled })}>
      <Swatches label="银河颜色" list={skyLayerColors(config, 'milkyWay')} value={sky.milkyWay.colors} onChange={colors => set('milkyWay', { colors })} />
      {range('milkyWay', 'intensity', '强度', v => level(v, STRENGTH))}
      {range('milkyWay', 'tilt', '走向', tiltName)}
    </Layer>
    <Layer title="渐变天边" on={sky.glow.enabled} onToggle={enabled => set('glow', { enabled })}>
      <Swatches label="天边颜色" list={skyLayerColors(config, 'glow')} value={sky.glow.colors} onChange={colors => set('glow', { colors })} />
      {range('glow', 'intensity', '强度', v => level(v, STRENGTH))}
      {range('glow', 'height', '高度', v => level(v, ['低', '中', '高']))}
    </Layer>
    <Layer title="月亮" hint={`按访客打开页面当天（北京时间）的真实月相显示。今天是${moonName(moonPhase())}。`}
      on={sky.moon.enabled} onToggle={enabled => set('moon', { enabled })} />
  </>
}

export function ScenePane({ config, edit }: PaneProps) {
  const { terrain, weather } = config
  return <>
    <h3>场景</h3>
    <p className="lede">天空、远景和天气。</p>
    <section className="grp">
      <h4>天空</h4>
      <p className="hint">星星、极光、银河和渐变天边可以同时打开，叠在一起。</p>
      <SkyLayers config={config} edit={edit} />
    </section>
    <section className="grp">
      <h4>远景</h4>
      <Seg label="远景" value={terrain.type} onChange={type => edit(c => ({ ...c, terrain: { ...c.terrain, type } }))}
        options={[{ value: 'mountains', label: '雪山' }, { value: 'forest', label: '森林' }, { value: 'town', label: '小镇' }, { value: 'none', label: '无' }]} />
    </section>
    <section className="grp">
      <h4>天气</h4>
      <Range label="雪量" value={weather.snow} min={0} max={1} step={0.05} display={weather.snow === 0 ? '不下雪' : level(weather.snow, ['小', '中', '大', '暴雪'])}
        onChange={snow => edit(c => ({ ...c, weather: { snow } }))} />
    </section>
  </>
}

export function TreePane({ config, edit }: PaneProps) {
  const { tree } = config
  const setTree = (patch: Partial<TreeConfig['tree']>) => edit(c => ({ ...c, tree: { ...c.tree, ...patch } }))
  // Linked shares of the coloured stardust: primary colorMix, accent 1 − colorMix. A colour switched off hands the
  // whole coloured part to the other; both sliders then show that fixed split and are disabled.
  const linked = tree.primaryEnabled && tree.accentEnabled
  const primaryPart = tree.primaryEnabled ? (tree.accentEnabled ? tree.colorMix : 1) : 0
  const accentPart = tree.accentEnabled ? (tree.primaryEnabled ? 1 - tree.colorMix : 1) : 0
  const setMix = (primary: number) => setTree({ colorMix: Math.round(Math.min(1, Math.max(0, primary)) * 100) / 100 })
  const percent = (v: number) => `${Math.round(v * 100)}%`
  return <>
    <h3>树身</h3>
    <p className="lede">针叶、星尘密度和树身配色，改动会立刻出现在预览里。</p>
    <section className="grp">
      <h4>形态</h4>
      <div className="field"><span className="label">针叶</span>
        <Seg label="针叶" value={tree.needles} onChange={needles => setTree({ needles })}
          options={[{ value: 'spruce', label: '云杉' }, { value: 'frost', label: '雪凇' }, { value: 'emerald', label: '翡翠' }, { value: 'none', label: '无' }]} />
      </div>
      {config.theme === 'galaxy-dream' ? <Range label="树身粒子" value={tree.strands} min={LIMITS.strands.min} max={LIMITS.strands.max} step={1000}
        display={tree.strands.toLocaleString('en-US')} onChange={strands => setTree({ strands })} />
      : <Range label="星尘密度" value={tree.particles} min={LIMITS.particles.min} max={LIMITS.particles.max} step={500}
        display={tree.particles.toLocaleString('en-US')} onChange={particles => setTree({ particles })} />}
    </section>
    <section className="grp">
      <h4>星尘配色</h4>
      <div className="colorset">
        <Swatches label="主色" list={primaries(config)} value={tree.primary} onChange={primary => setTree({ primary })} />
        <Layer title="主色星尘" hint="星尘里的主要颜色" on={tree.primaryEnabled} onToggle={primaryEnabled => setTree({ primaryEnabled })}>
          <Range label="主色亮度" value={tree.primaryBrightness} min={0} max={1} step={0.01}
            display={level(tree.primaryBrightness, ['柔和', '明亮', '醒目', '耀眼'])} onChange={primaryBrightness => setTree({ primaryBrightness })} />
        </Layer>
      </div>
      <div className="colorset">
        <Swatches label="点缀色" list={accents(config)} value={tree.accent} onChange={accent => setTree({ accent })} />
        <Layer title="点缀星尘" hint="混在星尘里的第二种颜色" on={tree.accentEnabled} onToggle={accentEnabled => setTree({ accentEnabled })}>
          <Range label="点缀亮度" value={tree.accentBrightness} min={0} max={1} step={0.01}
            display={level(tree.accentBrightness, ['柔和', '明亮', '醒目', '耀眼'])} onChange={accentBrightness => setTree({ accentBrightness })} />
        </Layer>
      </div>
      <Layer title="彩色星尘占比" hint="主色和点缀色的占比互相关联，合计 100%，调整一个时另一个会自动变化。暖白和淡蓝固定约占星尘的 20%。" on>
        <Range label="主色占比" value={primaryPart} min={0} max={1} step={0.01} disabled={!linked}
          display={percent(primaryPart)} onChange={setMix} />
        <Range label="点缀占比" value={accentPart} min={0} max={1} step={0.01} disabled={!linked}
          display={percent(accentPart)} onChange={v => setMix(1 - v)} />
      </Layer>
    </section>
  </>
}

export function DecorPane({ config, edit }: PaneProps) {
  const { tree, decor } = config
  const setTree = (patch: Partial<TreeConfig['tree']>) => edit(c => ({ ...c, tree: { ...c.tree, ...patch } }))
  const setDecor = (patch: Partial<TreeConfig['decor']>) => edit(c => ({ ...c, decor: { ...c.decor, ...patch } }))
  return <>
    <h3>装饰</h3>
    <p className="lede">树顶、礼盒、彩球和灯串。</p>
    <section className="grp">
      <h4>树顶</h4>
      <div className="field"><span className="label">树顶形状</span>
        <Seg label="树顶" value={tree.topper} onChange={topper => setTree({ topper })}
          options={[{ value: 'star', label: '星星', icon: Star }, { value: 'snowflake', label: '雪花', icon: Snowflake }, { value: 'heart', label: '爱心', icon: Heart }, { value: 'orbit', label: '星环', icon: Orbit }]} />
      </div>
      <Range label="树顶大小" value={tree.topperSize} min={LIMITS.topperSize.min} max={LIMITS.topperSize.max} step={0.05}
        display={tree.topperSize === 1 ? '默认' : `${Math.round(tree.topperSize * 100)}%`} onChange={topperSize => setTree({ topperSize })} />
    </section>
    <section className="grp">
      <h4>礼盒与彩球</h4>
      <Range label="礼盒数量" value={decor.boxes} min={LIMITS.ornaments.min} max={LIMITS.ornaments.max} step={10}
        display={String(decor.boxes)} onChange={boxes => setDecor({ boxes })} />
      <Range label="彩球数量" value={decor.bells} min={LIMITS.ornaments.min} max={LIMITS.ornaments.max} step={10}
        display={String(decor.bells)} onChange={bells => setDecor({ bells })} />
      <Swatches label="礼盒配色" list={boxColors(config)} value={decor.boxColors} onChange={boxColors => setDecor({ boxColors })} />
      <Swatches label="彩球主色" list={bellColors(config)} value={decor.bellColor} onChange={bellColor => setDecor({ bellColor })} />
    </section>
    <section className="grp">
      <h4>灯串</h4>
      <Seg label="灯串" value={decor.garland} onChange={garland => setDecor({ garland })}
        options={[{ value: 'warm', label: '暖光' }, { value: 'candy', label: '糖果' }, { value: 'ice', label: '冰蓝' }, { value: 'none', label: '无' }]} />
      {decor.garland !== 'none' && <Layer title="跟随点缀色" hint="比例低时先换彩色小灯，再往上换普通小灯" on={decor.garlandAccent.enabled}
        onToggle={enabled => setDecor({ garlandAccent: { ...decor.garlandAccent, enabled } })}>
        <Range label="跟随比例" value={decor.garlandAccent.share} min={0} max={1} step={0.05}
          display={`${Math.round(decor.garlandAccent.share * 100)}%`} onChange={share => setDecor({ garlandAccent: { ...decor.garlandAccent, share } })} />
      </Layer>}
    </section>
  </>
}

export function MotionPane({ config, edit, onReplayOpening }: PaneProps & { onReplayOpening: () => void }) {
  const { tree, effects } = config
  const setTree = (patch: Partial<TreeConfig['tree']>) => edit(c => ({ ...c, tree: { ...c.tree, ...patch } }))
  return <>
    <h3>动效</h3>
    <p className="lede">开场动画、旋转绽放和画面光效。</p>
    <section className="grp">
      <h4>开场动画</h4>
      <Layer title="开场动画" hint="打开页面时先点亮树顶，再由它盘旋而上，带着星光、彩球和礼物聚拢成树；关掉后直接显示完整的树" on={tree.assemble}
        onToggle={assemble => setTree({ assemble })}>
        <Range label="爆炸大小" value={tree.topperBurst} min={LIMITS.topperBurst.min} max={LIMITS.topperBurst.max} step={0.05}
          display={tree.topperBurst === 1 ? '默认' : `${Math.round(tree.topperBurst * 100)}%`}
          onChange={topperBurst => setTree({ topperBurst })} />
      </Layer>
      <button type="button" className="btn quiet" style={{ width: '100%' }} onClick={onReplayOpening}>重播开场动画</button>
    </section>
    <section className="grp">
      <h4>旋转与绽放</h4>
      <Layer title="自动旋转" hint="关掉后树静止，访客仍可拖动或用手势转动" on={tree.rotate.enabled}
        onToggle={enabled => setTree({ rotate: { ...tree.rotate, enabled } })}>
        <Range label="旋转速度" value={tree.rotate.speed} min={0} max={1} step={0.05}
          display={tree.rotate.speed === 0.5 ? '默认' : level(tree.rotate.speed, ['很慢', '较慢', '较快', '很快'])}
          onChange={speed => setTree({ rotate: { ...tree.rotate, speed } })} />
      </Layer>
      <Range label="绽放范围" value={tree.burstSize} min={0} max={1} step={0.05}
        display={tree.burstSize === 0.5 ? '默认' : level(tree.burstSize, ['较小', '略小', '较大', '很大'])}
        onChange={burstSize => setTree({ burstSize })} />
    </section>
    <section className="grp">
      <h4>画面光效</h4>
      <Range label="辉光" value={effects.bloom} min={0} max={1} step={0.01} display={effects.bloom === 0 ? '关' : level(effects.bloom, ['柔和', '明亮', '耀眼'])}
        disabled={effects.lite}
        onChange={bloom => edit(c => ({ ...c, effects: { ...c.effects, bloom } }))} />
      <Layer title="轻量模式 (Lite)" hint="关闭辉光后处理并降低粒子与几何体精度，设备发烫或掉帧时可开启" on={effects.lite}
        onToggle={lite => edit(c => ({ ...c, effects: { ...c.effects, lite } }))} />
    </section>
  </>
}
