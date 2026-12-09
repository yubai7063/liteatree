import { escapeHtml } from './http'
import { contentSecurityPolicy, scriptHash } from './security'

// The viewer's status screens, ported from design/mockups/viewer-states.html. Server-rendered and self-contained:
// no renderer, no web fonts, no platform branding (AGENTS.md: viewer pages stay clean).

const ICONS = {
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  snowflake: '<path d="m10 20-1.25-2.5L6 18"/><path d="M10 4 8.75 6.5 6 6"/><path d="m14 20 1.25-2.5L18 18"/><path d="m14 4 1.25 2.5L18 6"/><path d="m17 21-3-6h-4"/><path d="m17 3-3 6 1.5 3"/><path d="M2 12h6.5L10 9"/><path d="m20 10-1.5 2 1.5 2"/><path d="M22 12h-6.5L14 15"/><path d="m4 10 1.5 2L4 14"/><path d="m7 21 3-6-1.5-3"/><path d="m7 3 3 6h4"/>',
  gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>',
  ban: '<path d="M4.929 4.929 19.07 19.071"/><circle cx="12" cy="12" r="10"/>',
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>',
  circleX: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  arrowRight: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
}
const icon = (name: keyof typeof ICONS, cls = 'ico s', attrs = '') =>
  `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"${attrs}>${ICONS[name]}</svg>`
const flake = (name: keyof typeof ICONS) => icon(name, 'ico flake', ' style="width:34px;height:34px;stroke-width:1"')

const STYLE = `
:root{--serif:"Noto Serif SC","Songti SC","STSong",serif;--sans:"PingFang SC","Microsoft YaHei UI","Noto Sans SC",system-ui,sans-serif;--mono:ui-monospace,"SF Mono",Menlo,monospace;--cream:#fff0d2;--berry:#ff8a8a;--ember:#f2b35b}
*{box-sizing:border-box}
html,body{height:100%;margin:0;overflow:hidden}
body{background:#030c15;font-family:var(--sans);color:#d9dccf;-webkit-font-smoothing:antialiased}
button,input{font:inherit}
button{cursor:pointer}
.ico{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}
.ico.s{width:16px;height:16px}
.night{position:fixed;inset:0;display:grid;place-items:center;overflow:hidden;background:radial-gradient(ellipse at 50% 48%,#19394a 0%,#102633 34%,#071522 67%,#030c15 94%)}
.night::before{content:"";position:absolute;inset:-18%;background:radial-gradient(ellipse at 67% 4%,#1a796a5c 0%,transparent 49%),radial-gradient(ellipse at 95% 51%,#4d25643f 0%,transparent 48%),radial-gradient(ellipse at 2% 22%,#425a804a,transparent 45%);filter:blur(26px);animation:drift 12s ease-in-out infinite alternate;pointer-events:none}
@keyframes drift{to{transform:translate3d(3%,2%,0) scale(1.04)}}
.night canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.say{position:relative;width:min(400px,calc(100vw - 32px));text-align:center;transform:translateY(-3vh)}
.say .flake{color:#edc48d;filter:drop-shadow(0 0 12px #f4ce8c82)}
.say h1{margin:18px 0 0;font:600 clamp(24px,5.4vw,30px)/1.35 var(--serif);letter-spacing:.06em;color:var(--cream);text-shadow:0 0 30px #e6b87750}
.say p{margin:12px 0 0;color:#d9dccf;font-size:15px;line-height:1.75;letter-spacing:.02em}
.say code{font:500 14px var(--mono);color:#f5dcae;word-break:break-all}
.rule{display:flex;align-items:center;justify-content:center;gap:10px;margin:22px 0 0;color:#e5be82;font-size:11px}
.rule::before,.rule::after{content:"";width:55px;height:1px;background:linear-gradient(90deg,transparent,#e9c18e9d)}
.rule::after{transform:rotate(180deg)}
.lock{margin-top:26px;display:grid;gap:12px;text-align:left}
.pw{position:relative}
.pw input{width:100%;height:50px;padding:0 50px 0 16px;border-radius:9px;border:1px solid #e4bf8d55;background:#0b1d2ccc;color:#fff3df;font-size:16px;outline:none;transition:border-color .18s,box-shadow .18s}
.pw input::placeholder{color:#9aa9a6}
.pw input:focus{border-color:#f5cea0;box-shadow:0 0 0 3px #f5cea022}
.pw input.is-bad{border-color:#ff8a8a99}
.pw .peek{position:absolute;right:5px;top:5px;width:40px;height:40px;border:0;border-radius:7px;background:transparent;color:#b9c3bd;display:grid;place-items:center}
.pw .peek:hover{color:#fff0d9;background:#ffffff0d}
.open{height:50px;display:flex;align-items:center;justify-content:center;gap:10px;border-radius:9px;border:1px solid #e4bf8d99;background:#1d3138;color:#ffe7b9;font-size:15px;transition:background .18s,border-color .18s}
.open:hover{border-color:#f5cea0;background:#283c43}
.open[disabled]{opacity:.5;cursor:not-allowed}
.note{display:flex;gap:8px;align-items:flex-start;font-size:13px;line-height:1.55;color:#c8d0ca}
.note .ico{margin-top:1px;flex:none}
.note.bad{color:#ffc2c2}.note.bad .ico{color:var(--berry)}
.note.warn{color:#f6d6a6}.note.warn .ico{color:var(--ember)}
.say .small{margin-top:18px;font-size:13px;color:#9fb0ad}
@media (max-width:640px){.say{transform:none}}
@media (prefers-reduced-motion:reduce){.night::before{animation:none}}
`

// Night-sky particles, same parameters as the viewer's intro screen.
const SKY = `(()=>{const canvas=document.getElementById('sky'),ctx=canvas.getContext('2d');const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;let seed=6196;const rng=()=>((seed=Math.imul(seed^seed>>>15,1|seed)+0x6D2B79F5|0)>>>0)/4294967296;const ps=Array.from({length:220},()=>({x:rng(),y:rng(),a:rng(),speed:.15+rng()*.52,phase:rng()*Math.PI*2,size:.6+Math.pow(rng(),5)*5.2,glyph:rng()>.87,tint:rng()>.77}));let w=0,h=0;const t0=performance.now();function size(){w=canvas.clientWidth;h=canvas.clientHeight;const s=Math.min(1.65,devicePixelRatio);canvas.width=w*s;canvas.height=h*s;ctx.setTransform(s,0,0,s,0,0);if(reduced)paint(t0)}function paint(now){const t=(now-t0)/1000;ctx.clearRect(0,0,w,h);ctx.globalCompositeOperation='lighter';for(const p of ps){const x=p.x*w+Math.sin(t*.26+p.phase)*12,y=((p.y+t*p.speed*.025)%1)*h;ctx.fillStyle=p.tint?'#f3c88f':'#b8fff0';ctx.globalAlpha=(.23+p.a*.65)*(.64+.36*Math.sin(t*.77+p.phase));if(p.glyph){ctx.font=(5+p.size*2.15)+'px Georgia';ctx.fillText('✦',x,y)}else{ctx.beginPath();ctx.arc(x,y,p.size*.55,0,Math.PI*2);ctx.fill()}}ctx.globalAlpha=1;if(!reduced)requestAnimationFrame(paint)}addEventListener('resize',size);size();if(!reduced)requestAnimationFrame(paint)})()`

const PEEK = `document.querySelector('[data-peek]').onclick=e=>{const i=document.getElementById('pw'),b=e.currentTarget,on=i.type==='password';i.type=on?'text':'password';b.setAttribute('aria-label',on?'隐藏密码':'显示密码');b.innerHTML=on?${JSON.stringify(icon('eyeOff'))}:${JSON.stringify(icon('eye'))}}`

function page(title: string, body: string, script = '') {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#030c15">
<meta name="robots" content="noindex">
<link rel="icon" type="image/png" href="/_v/favicon.png">
<title>${title}</title>
<style>${STYLE}</style>
</head>
<body>
<main class="night"><canvas id="sky" aria-hidden="true"></canvas>
${body}
</main>
<script>${SKY};${script}</script>
</body>
</html>`
}

/** The status pages' two possible inline scripts, allowed by hash (security.ts). */
export const PAGE_CSP = contentSecurityPolicy([scriptHash(`${SKY};`), scriptHash(`${SKY};${PEEK}`)])

export type PasswordState = 'ask' | 'wrong' | 'limit'

export function passwordPage(state: PasswordState) {
  return page('需要密码', `<section class="say">
  ${flake('lock')}
  <h1>这是一份带锁的礼物</h1>
  <p>输入送你礼物的人告诉你的密码，就能打开它。</p>
  <form class="lock" method="post" action="/_/unlock">
    <div class="pw"><input id="pw" name="password" type="password" placeholder="访问密码" autocomplete="current-password" aria-label="访问密码" maxlength="32" required${state === 'wrong' ? ' class="is-bad" autofocus' : ''}><button type="button" class="peek" aria-label="显示密码" data-peek>${icon('eye')}</button></div>
    ${state === 'wrong' ? `<div class="note bad" role="alert">${icon('circleX')}<span>密码不对，再试一次。注意区分大小写。</span></div>` : ''}
    ${state === 'limit' ? `<div class="note warn" role="alert">${icon('alert')}<span>试的次数太多了，请过几分钟再来。</span></div>` : ''}
    <button class="open"${state === 'limit' ? ' disabled' : ''}>打开礼物${icon('arrowRight')}</button>
  </form>
  <p class="small">忘了密码？问问把链接发给你的人。</p>
</section>`, PEEK)
}

export const missingPage = (address: string) => page('页面不存在', `<section class="say">
  ${flake('snowflake')}
  <h1>这里还没有圣诞树</h1>
  <p><code>${escapeHtml(address)}</code><br>上没有页面。可能是链接少了几个字，或者地址已经改过。可以问问发给你链接的人。</p>
  <div class="rule"><span>✦</span></div>
</section>`)

export const draftPage = () => page('还没有发布', `<section class="say">
  ${flake('gift')}
  <h1>这棵树还在装扮中</h1>
  <p>它的主人还没有把它挂出来。<br>过一会儿再打开这个链接看看吧。</p>
  <div class="rule"><span>✦</span></div>
</section>`)

export const downPage = () => page('页面已下线', `<section class="say">
  ${flake('ban')}
  <h1>这个页面已下线</h1>
  <p>它因为违反服务说明，已经停止访问。</p>
</section>`)
