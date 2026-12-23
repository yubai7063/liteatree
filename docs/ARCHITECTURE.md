# 点亮一棵树 · 架构设计文档

> 状态：已确认（2026-12-08） · 适用范围：2026 圣诞季（运营至 2027 年 2 月底）

基于开源项目 [aurora-noel](https://github.com/wdaaaa/aurora-noel)（MIT）改造：把单机版 3D 极光圣诞树改造成**高度可配置的渲染器**，并在其上构建一个**邀请制多用户托管平台**。每个用户凭 secret-token 登录控制台，定制自己的圣诞树，并绑定 `{name}.{域名}` 二级域名对外访问。

---

## 1. 目标与非目标

**目标**
- 每个 token 对应一个圣诞树页面、一个二级域名、1GB 存储空间。
- 用户只面对网页控制台：编辑、预览、发布、导出，所有技术细节由平台完成。
- 大陆访问者可稳定打开页面（香港服务器）。
- 季节性运营：12/15 上线 V1，2027-02-28 停服并销毁全部数据，用户可提前导出离线包。

**非目标（V1）**
- 用户绑定自有域名（Custom Hostnames）。
- 视频、多页面、多语言。
- 服务器外的异地备份、横向扩展、图片自动审核。

---

## 2. 关键决策汇总

| 领域 | 决策 |
|---|---|
| 运营周期 | 12/15 上线 V1，之后持续追加功能；2027-01-01 起在控制台提醒停服（查看页和首页不显示）；2027-02-28 24 点（北京时间）停服，当晚手动执行销毁脚本 |
| 服务器 | 香港机房（不经过阿里云/腾讯云），从小配置起步，按需升级；全部数据存本地磁盘。和其他服务共用一台机器（`flowpier`，4 核 / 4GB），80/443 由已有的 Nginx Proxy Manager 占用（2026-12-09 确认） |
| 域名 / DNS | 在 Cloudflare Registrar 注册（2026-12-09，原计划 NameSilo），DNS 由 Cloudflare 托管，**只做 DNS 解析，不开代理**。域名为 `liteatree.site`（2026-12-09 确定），代码里一律读环境变量 `APP_DOMAIN`，不写死（设计稿里的 `christmastree.site` 只是占位）；本地开发用 `APP_DOMAIN=localhost`，子域名走 `*.localhost` |
| 入口 / 证书 | 服务器上已有的 Nginx Proxy Manager 负责 443 和证书（2026-12-09 确认，取代原定的 Caddy）：一个 Proxy Host 包含 `{域名}` 和 `*.{域名}`（`www` 由泛域名覆盖，单独列出会被 Let's Encrypt 拒绝），转发到 `liteatree-app:8787`；通过 Cloudflare DNS API 做 DNS-01 验证，签发泛域名证书。我们的容器不对外开端口。配置步骤见 `deploy/README.md` |
| 技术栈 | TypeScript 全栈：Hono（Node）+ React/Vite + PostgreSQL；Docker Compose 部署 |
| 语言 | 只做简体中文，代码预留 i18n 结构 |
| 身份 | 邀请制 secret-token，永久有效（到停服为止），就是登录凭证，可自助重置并保留历史 |
| 订单绑定 | 激活时必须填第三方平台订单号，和最初的 token 绑定，用于补发 |
| 审核 | 只做基础敏感词过滤；运营后台可人工封禁或下线 |
| 备份 | 每天导出数据库，本地保留 3 份，外加服务商快照；导出离线包就是用户自己的备份 |

---

## 3. 系统架构

```
              Cloudflare DNS（只解析）
  {域名}          ─┐   A 记录 → 香港服务器 IP
  admin.{域名}    ─┤
  *.{域名}        ─┘
                     │
              ┌──────▼──────────────── 香港服务器（Docker Compose）───────┐
              │ Nginx Proxy Manager :443（已有，共用）泛域名证书（DNS-01）    │
              │   │                                                     │
              │   ▼                                                     │
              │ app（Node + Hono）                                       │
              │   ├─ Host 路由                                           │
              │   │    {域名}         → 首页展示页（landing）             │
              │   │    admin.{域名}   → 用户控制台 + 运营后台（SPA）+ /api │
              │   │    {sub}.{域名}   → 查看页（注入已发布配置）           │
              │   ├─ /api/*  控制台 API                                  │
              │   ├─ /media/* 媒体读取（鉴权、访问密码校验）               │
              │   └─ 静态资源（各前端构建产物）                            │
              │                                                         │
              │ postgres   用户、token、站点、版本、统计                    │
              │ /data/media/u/{userId}/…   照片、音乐（本地磁盘卷）          │
              │ /data/backup/  每天 pg_dump，保留 3 份                     │
              └─────────────────────────────────────────────────────────┘
```

### 3.1 Host 路由

| Host | 内容 |
|---|---|
| `{域名}`、`www.{域名}` | 首页展示页：示例圣诞树 demo + 功能介绍 + 「进入控制台」按钮 |
| `admin.{域名}` | `/` 用户控制台；`/ops` 运营后台；`/api/*` |
| `{sub}.{域名}` | 用户的圣诞树查看页；子域名不存在、未发布或被封禁时显示对应的提示页 |

### 3.2 查看页请求流程

1. 解析 Host，得到 `sub`，在内存 LRU 缓存或 PostgreSQL 中查出站点。
2. 站点开启了访问密码且请求没有有效 cookie → 返回密码页。
3. 把已发布的配置注入 HTML：`<script>window.__TREE__=…</script>`，同时写入 `<title>` 和 OG 标签。
4. 前端渲染器读取 `window.__TREE__` 渲染；媒体通过 `/media/{assetId}/{thumb|large|audio}` 加载。
5. 访问统计开启时，计数加 1（只计次数，不记录 IP 或身份）。

发布时清除这个站点的缓存。

---

## 4. 身份认证与隔离

### 4.1 token
- 格式：`XMAS-XXXX-XXXX-XXXX-XXXX`，16 位字符，取自去掉 `0 O 1 I L` 的 Crockford 风格字母表，约 80 位熵。
- 只存 SHA-256 哈希，明文只在生成或重置时显示一次（运营批量生成时导出 CSV）。
- 状态：`unused` → `active` → `revoked`（被重置或封禁）。
- **重置**：用户在控制台生成新 token，旧 token 立刻作废；每次重置都记录在 `tokens` 表里，保留完整历史。
- **补发**：运营在后台按订单号搜到用户后，为其签发新 token。

### 4.2 会话
- 登录：`POST /api/auth/login {token}` → 设置 HttpOnly、Secure、SameSite=Lax 的 session cookie，**不设置 Domain 属性**，只对 `admin.{域名}` 有效，有效期 30 天。
- 前端不保存 token。
- 限流：登录接口按 IP 每分钟 10 次、每小时 50 次，超过返回 429。

### 4.3 激活流程（token 第一次登录时）
1. 输入 token。
2. 填写第三方平台订单号（必填）。
3. 选择子域名（实时检查是否可用）。
4. 勾选同意服务说明。
5. 进入编辑器，默认使用「极光雪山」主题生成草稿。

停服日期前 7 天关闭新 token 的激活（按 `Date.parse(shutdownAt)` 即 UTC 零点计算；停服日期 2027-02-28 时为北京时间 2027-02-21 08:00）。

### 4.4 隔离
- 所有 API 都从 session 取 `user_id`，不接受客户端传入的归属字段。
- 媒体存在 `/data/media/u/{userId}/` 下，资源 ID 用随机 UUID；读取时校验资源属于这个站点。
- 用户配置只作为数据渲染：文本全部转义，不允许 HTML 或 JS；上传文件类型白名单，禁止 SVG。
- 所有页面都带 CSP（`apps/server/src/security.ts`）：资源只允许同源，内联脚本只按 sha256 哈希放行（查看页注入的 `window.__TREE__`、状态页的星空脚本），另允许 `wasm-unsafe-eval`（手势控制的 MediaPipe）；`frame-ancestors 'self'`。

### 4.5 运营后台
- 入口 `admin.{域名}/ops`，用独立的超级管理员账号登录，需要 **TOTP 二次验证**。
- 账号通过 CLI 初始化：`pnpm ops:init`。密码用 argon2id 哈希（和用户 token 相同的库），TOTP 用 `otpauth`，同一个 30 秒步长的验证码只能用一次（`ops_admins.totp_last_step`）。

---

## 5. 子域名规则

- 正则：`^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$`，即 3–30 位。
- 保留词：`www admin api ops static assets media cdn mail smtp ftp dev test demo app help support status` 等。
- 要经过敏感词过滤。
- 每个用户最多改名 **3 次**；释放的名字**冷却 30 天**后才能被别人注册（存在 `subdomain_holds` 表中）。

---

## 6. 存储与配额

| 类型 | 规格 |
|---|---|
| 照片 | **在浏览器端处理**：纠正方向、去掉 EXIF/GPS，生成**缩略图**（长边 512px，JPEG q0.82，用于 3D 相框）和**大图**（长边 2560px，JPEG q0.85，用于全屏查看）；不保存原图；最多 100 张，可以排序，每张可加说明 |
| 音乐 | mp3 / m4a，单首不超过 20MB，最多 5 首，组成播放列表 |
| 视频 | V1 不支持 |
| 配额 | 每个用户 1GB，按实际存储的字节数计算（缩略图 + 大图 + 音频） |

- 照片统一用 JPEG（2026-12-09 确认）：Safari（包括 iOS 微信）的 canvas 不能编码 WebP，统一用 JPEG 后所有平台走同一条代码，不需要 WASM 编码器；体积比 WebP 大约三成，配额和访客流量都还宽裕。也不直接存原图：原图做 3D 贴图会撑爆手机显存，占满服务器带宽，还会带出 GPS 位置。
- 服务端只做类型（检查 magic bytes）、大小和配额校验，然后写入磁盘，不做图片计算。
- 上传采用两步提交：先上传文件，再在配置里引用；没有被引用的孤儿文件 24 小时后由定时任务清理。

---

## 7. 访问密码（可选）

- 用户在控制台设置 4–32 位密码，用 argon2id 哈希存储。
- 访客输入正确后，服务端下发**只对这个子域名有效**的签名 cookie（HMAC，有效期 7 天）。
- **整站保护**：HTML 和所有 `/media/*` 请求都要校验 cookie。
- 密码页按 IP 加子域名限流。
- 用户修改密码后，之前下发的 cookie 全部失效（cookie 里带密码版本号）。

---

## 8. TreeConfig（页面配置）

前后端共用同一份 zod schema（`packages/config`），带版本号。最终配置的合并顺序：**默认值 → 主题预设 → 用户覆盖**。

```ts
TreeConfig {
  version: 3
  theme: 'aurora-peaks' | 'starry-night' | 'twilight-town' | 'golden-candle' | 'galaxy-dream'
  sky:     { horizon, zenith,                                      // 底色
             stars:    { enabled, density, brightness, size, color, twinkle, twinkleSpeed },
             aurora:   { enabled, intensity, height, tilt, colors: [低, 高, 紫] },
             milkyWay: { enabled, intensity, tilt,   colors: [雾, 核心, 尘埃] },
             glow:     { enabled, intensity, height, colors: [天边, 光带, 上方] },
             moon:     { enabled } }                               // 滑块都是 0..1
  terrain: { type: 'mountains' | 'forest' | 'town' | 'none', palette: string[], fog: { color, near, far } }
  tree:    { primary, primaryEnabled, primaryBrightness: 0..1,
             accent, accentEnabled, accentBrightness: 0..1,
             colorMix: 0..1,                                     // 彩色星尘里主色的占比，点缀色 = 1 − colorMix
             needles: 'spruce' | 'frost' | 'emerald' | 'none', particles: number,
             strands: 3000..40000,                               // 只用于鎏金星河：树身光带的粒子数，代替 particles
             topper: 'star' | 'snowflake' | 'heart' | 'orbit',
             topperSize: 0.5..2,                                 // 树顶大小，1 = 原版；以树尖为底向上放大
             rotate: { enabled, speed: 0..1 },                   // 自动旋转；0.5 = 原版转速，关掉后仍可拖动、手势旋转
             assemble,                                           // 开场动画：树顶描线点亮 → 下落聚星 → 盘旋登顶成树；关掉直接显示完整的树
             burstSize: 0..1 }                                   // 绽放范围：光球内核和外圈 ×0.9..1.8，默认 0.5 = ×1.35
  decor:   { boxes, bells, boxColors: [string, string], bellColor, garland: 'warm' | 'candy' | 'ice' | 'none',
             garlandAccent: { enabled, share: 0..1 } }
  weather: { snow: 0..1 }   // 0.5 = version 1 的最大值（2000 片），1 = 16000 片且雪花大四成；lite 最多 2500、触屏最多 6000
  effects: { bloom: 0..1 }
  text:    { pageTitle, name, message, font: 'sans' | 'serif' | 'kai' | 'brush' | 'hand', introText,
             countdown: { enabled, mode: 'countdown' | 'elapsed', target: 'christmas' | ISODate, label, suffix, units: 'days' | 'years' | 'clock' } }
  gallery: { photos: [{ assetId, caption }] }          // 顺序即展示顺序
  audio:   { autoplay, tracks: [{ assetId | 'default', title }] }   // autoplay 被浏览器拦截时，访客第一次点击或触摸页面时开始播放
}
```

**天空图层**（2026-12-09）：星星、极光、银河、渐变天边四个图层可以同时开启、叠加混合，各有开关和滑块。原来的三种天空（极光 / 星空 / 渐变）改为三套**预设**（`packages/config/src/sky.ts`）：选预设只填入各图层的开关和滑块，不动颜色和月亮，之后仍可微调；控制台按当前值是否等于某套预设来高亮它。月亮按访客当天（北京时间）的真实月相显示，日期超出运营期（2026-12-01 至 2027-02-28）时取最近的一端（`moon.ts`，Meeus 低精度公式）。

**主色与点缀色**（2026-12-10）：星尘由主色、点缀色、暖白和淡蓝组成（原版 62:18:12:8）。暖白和淡蓝固定占 20%（12% + 8%），其余 80% 是彩色星尘，按 `colorMix` 分给主色（colorMix）和点缀色（1 − colorMix），两者合计始终 100%，控制台的两个占比滑块联动（`stardustShares`，`packages/config/src/stardust.ts`）。关掉一种颜色时另一种占满彩色部分，两个滑块显示固定的 100% / 0% 并禁用；两个都关掉时星尘只有暖白和淡蓝。旧数据的 `primaryShare` / `accentShare`（各自占整个星尘）由 `resolveConfig` 按比例换成 `colorMix`（点缀色先按原来的规则截到 1 − 主色；只有 `accentShare` 时主色按原版 62/82 计）。`primaryBrightness` / `accentBrightness` 为 0 时与原版同亮同大，往上同时提高亮度下限、上限和粒子大小。默认 colorMix 0.61（即原来的 55 : 35），主色亮度 0.4，最终星尘为主色约 49%、点缀色约 31%、暖白 12%、淡蓝 8%。`decor.garlandAccent` 打开后，灯串小灯按 `share` 的比例换成点缀色：先换原本的彩色小灯（`tintOf` 的 accent 位置，约 18%），再换普通小灯，白色闪光灯不变。旧数据缺这些字段时由 `resolveConfig` 补默认值（`GET /api/site` 返回的草稿和发布版本也经过它）。

**文字字体**（2026-12-23）：`text.font` 用于称呼、祝福语和中文标题，英文标题始终是 Cormorant。`sans`（默认，旧数据缺字段时也是它）用访客的系统字体；`serif` 思源宋体、`kai` 霞鹜文楷、`brush` 马善政毛笔楷书、`hand` 小赖字体（Excalidraw 的手绘字体，英文和数字配 Excalifont）来自 npm 字体包（均为 OFL），随查看页自托管，按 unicode-range 切片，选中后才加载，访客只下载用到的切片（`apps/viewer/src/fonts.ts`）。祝福语里的换行原样显示。

**纪念日**（2026-12-10）：`text.countdown` 是控制台「文字」页的「纪念日」，有两种方式。`mode: 'countdown'`（默认，旧数据缺字段时也是它）与原来一样：倒数到圣诞节或自定义日期的天、时、分、秒，过了日期停在 0。`mode: 'elapsed'` 是正计时：从 `target`（过去的日期，精确到分钟，按北京时间录入）起已经过了多久，每秒更新，日期在未来时显示 0。正计时显示为「`label` 数字 单位 `suffix`」，例如「我们已经在一起 520 天啦」；`units` 选 `days`（默认，只显示天数）、`years`（「1 年 155 天」，不满一年只显示天）或 `clock`（天时分秒四格，不显示 `suffix`）。`suffix` 最多 6 个字，和 `label` 一样过敏感词检查。切换方式时，没改过的默认文案换成另一种方式的默认值（倒计时「距离圣诞节」/「距离纪念日」，正计时「我们已经在一起」+「啦」）。`elapsed` 配 `'christmas'` 的数据不会由控制台产生，查看页按倒计时处理。

**开场动画**（2026-12-18 改版，取代 12-10 的漩涡开场和开场页）：查看页不再有开场页。设了访问密码的树先显示纯黑屏和一个密码框；验证通过后输入框淡出，全黑停顿一下，再播三维开场。没设密码的树直接从黑屏开始播。开场在黑色背景上进行（渲染器 `opening.js` 时间线，各主题相同，约 16.9 秒，lite 约 11 秒）：

1. 屏幕中间先亮起树顶装饰轮廓上的关键点，再有一条光线按顺序把各点连起来，勾出轮廓，然后树顶实体整体变亮。星环树顶的三个环错开起步、方向交替，各自点亮并描线，全程保持转动。这时树顶放大到约 2.3 倍，正对镜头。
2. 树顶下落到树底（灯串螺旋的起点），同时缩到「树顶大小」100% 的 80%。下落的 3 秒里，星尘和彩球从四周飞入，聚成最大范围的光球（不受「绽放范围」影响），树顶到底后 0.5 秒聚齐，这时最先归位的一批已经开始成树；光球一直朝树顶的飞行方向缓缓转动。
3. 树顶到底时不停顿，顺势转入灯串的螺旋，绕约 7 圈登顶，用时 7 秒：起步比下落末速略快，之后越转越快，到树尖前才减速（`climbAt`，`opening.js`）。灯串（选了的话）在它身后点亮。星尘和彩球按树顶飞过的先后收拢成树，晚 0.5 秒到位（`spiralPass`，`tree.js`）；越靠后的动身越早、飞得越久，光球聚齐后不会停在原地（`homeAt`）。
4. 树顶到达树尖后的 0.5 秒里缩放到设定的大小，树也在这时完成。枝叶、树干和礼盒按较慢的节奏淡入（`reveal`）；同时树顶装饰处触发一次粒子爆炸（`BURST_AT`，`scene.js` 的 `topperBurst`，电脑 2000 / 触屏 1000 / lite 450 颗，范围由 `tree.topperBurst` 0.3–2 调节、默认 1 铺满画面），粒子从暖白向四周大幅炸开，天空、地形、地面光晕（鎏金星河是星盘）和环境飘雪随爆炸快速淡入（`world`，约 0.8 秒）。炸出的粒子随后冷却为和飘雪一致的冰蓝柔圆粒子，随风飘落并逐渐消失（延续到开场结束后）。开场结束后，页面上的标题和按钮才淡入。
5. 成树时有一部分星光不归位，继续在树周围飘浮，数量随照片张数增加（每张 148 颗，总数有上限：电脑 14800、触屏 6000、lite 1600，`strays.js`）。照片的出场分两段：**第一段在圣诞树还在构建时**，这些星光就由低到高、分批汇聚成一个个相框形状（`formEntry`，着色器里的 `go`）；到树成形时所有相框粒子簇已就位。**第二段随树顶的粒子爆炸开始**，约 1.2 秒内所有粒子簇几乎同时渐变成照片（由低到高只差 0.24 秒），和天空、地面一起出现——框内星光取照片颜色、真实照片浮现、星光消散（`photoEntry`）。两段都由同一条进度驱动（`opening.js` 的 `GATHERED`/`REVEALS` 分界），与张数无关，在开场结束前完成；还没显影的照片不响应点击。点「跳过」时照片直接就位。

6. 树底的**礼盒**用同样的「先聚形、后凝实」：不再随光球飞入，而是各自待在原位，成树过程中由一小团星光就地聚成礼盒的体积（`tree.js` 的 `makeBoxDust`，粒子面偏向盒面所以读作方盒，星光取各自包装纸的颜色）；成树之后（随天空、枝叶一起 `reveal`）噪点消融把实体礼盒「刻」出来，星光同时消散。礼盒粒子每盒 16 颗，`?lite` 不生成粒子、礼盒直接消融淡入。彩球（bells）仍按原样随光球飞入。

开场期间的操作和「星光漂浮」模式一样：鼠标或手指拖动转动星光，滚轮或双指缩放；按住不会绽放，照片也不响应，直到开场结束。区别是扩散范围：开场固定用最大值（`BALL_SIZE`），手机竖屏也按整个屏幕算（此时标题和按钮还没出现），树顶按镜头距离放大（`topperZoom`），「星光漂浮」用「绽放范围」的设置。

右下角有灰色带下划线的「跳过」，点击直接显示完整的树。`tree.assemble` 关掉时，验证后直接显示完整的树。控制台预览（`?preview`）和 `prefers-reduced-motion` 时也跳过。音乐在密码提交后随开场开始；没设密码的树，访客第一次点击页面后才开始。工具栏的「重播开场」和装扮面板的「重播开场动画」（`world.replayOpening()`）从黑屏重播完整开场，树先转回正对镜头。工具栏的「隐藏界面」收起所有文字和按钮，只留它自己（变淡），再点恢复；刷新后不保留。在面板里重新打开「开场动画」时，播放的是较短的漩涡聚合（`assemble` 0 → 1，约 4.2 秒），照片在它快结束时同样由飘浮的星光汇聚而成。

**鎏金星河与装饰**（2026-12-22）：鎏金星河只把星尘换成光带、把地面换成星盘（`galaxy.js`），针叶、树顶、灯串、礼盒、彩球、开场和绽放都与其他主题走同一条路径。针叶和灯串有「无」（`none`，针叶选「无」时树干也隐藏），树顶有「星环」（`orbit`），所有主题都能选。鎏金星河预设默认是无针叶、无灯串、礼盒和彩球为 0、星环树顶。关闭自动旋转时星盘也停。树身的密度由 `tree.strands`（面板里的「树身粒子」，只在这个主题下显示，代替「星尘密度」）决定，默认 9000，lite 取四分之一，触屏最多 24000；超过 10000 时绽放光球按比例调暗，避免过曝。

**绽放范围**（2026-12-10）：绽放时星尘聚成以树为中心的光球（约 68% 在内核，其余散在外圈）。渲染器按镜头距离和可见宽高算出基准大小（内核 min(7, 半宽×0.86, 半高×0.62)，外圈 min(9.8, 半宽×1.15, 半高×0.85)，取自 aurora-noel），再乘 `0.9 + 0.9 × burstSize`。乘完再按画面留出的空间封顶：竖屏手机的内核不超出祝福语与底部按钮之间的空白带（×0.92，外圈 ×1.15），桌面和横屏不超出画面高度（内核 ×1，外圈 ×1.5，两侧可以溢出）。所以手机上空白带有限，默认档以上变化不大。缩放镜头时随时重算。控制台色板每组 8 到 10 个颜色；已存的颜色不在列表里时，以「当前颜色」排在最前，仍显示为选中。

**版本升级**：当前是 version 3。version 1、2 的鎏金星河数据里存着当时不生效的装饰设置，`upgradeConfig` 把它们改成当时实际看到的样子（针叶和灯串 `none`、树顶 `orbit`、礼盒和彩球 0，`strands` 取原来的 `particles`）；其他主题从 2 到 3 只改版本号。version 1 的 `sky: { type, colors[6], starDensity }` 由 `upgradeConfig` 映射为对应预设的参数：colors 依次是底色两色、该类型图层的三色、星光色；starDensity 0..1 落在新刻度的 0.2..0.6；雪量减半（新刻度上限是原来的 5 倍）。`resolveConfig` 先升级再合并，所以旧的前端或数据都能通过校验；服务端启动时的数据迁移 `003_sky_layers.data` 把库里已有的草稿和发布版本一次性改写成 version 2。

站点级设置（不属于 TreeConfig）：子域名、访问密码、是否开启访问统计（**默认关闭**）。

### 8.1 主题预设（V1）
1. **极光雪山**：原版风格。
2. **星空静夜**。
3. **暮色小镇**。
4. **暖金烛光**。
5. **鎏金星河**：深空里的光带树，脚下是星盘。

### 8.2 V1 之后的计划
- 更多天空和地形种类、树形、相框风格、字体。
- **可交互物件扩展点**：渲染器预留 `interactables` 接口，用于实现「树里藏一封情书，点击后弹出情书页」这类彩蛋，以及更多粒子效果。

---

## 9. 渲染器改造（`packages/renderer`）

- 把原项目写死在代码里的颜色和参数（`sky.js` 的 GLSL、`drawTerrain`、`scene.js` 的雾和灯光、`tree.js` 的针叶/灯串/星星、`gallery.js` 的相框材质）全部改成由 TreeConfig 驱动。
  - **可以实时生效的参数**（颜色、雾、辉光、雪量）改成 uniform 或材质属性，修改后立即更新。
  - **需要重建的参数**（地形类型、粒子数、树顶装饰）改变时，销毁并重建对应的 mesh。
- 天空和地形改成插拔式模块，每个模块实现同一个接口：`{ object, update(cfg), tick(t), dispose() }`。
- 对外 API：`createWorld(el, config, { mode: 'view' | 'preview', onOpenPhoto, opening, onOpeningEnd })`、`world.apply(config)`、`world.setPaused(paused)`、`world.skipOpening()`、`world.dispose()`。
- 相册改为先加载缩略图，点击后再加载大图。**全屏看照片**（P3，设计稿 `design/mockups/photo-view.html`）：鼠标单击相框，或手机上轻点已拉近的相框再点一次，渲染器调用 `onOpenPhoto(assetId)`（占位相框不触发）；「回忆相册」面板的缩略图也能打开。先显示已缓存的缩略图，只加载当前这一张的 `large`；左右切换（键盘方向键、手指左右滑、鼠标左右拖），首尾循环，Esc、关闭按钮或手机下滑关闭。预览模式不打开。树上已放大的相框也能左右滑、拖或按 ← → 换张，规则相同（`swipe.js`：横向超过 60px 才切换）；因此手机上第二次点击在松手时才打开全屏，鼠标按住照片 0.25 秒不动才算「按住绽放」。
- **查看模式**：开场动画（见上文「开场动画」；密码提交同时解锁音乐播放）、树/星光两种模式、拖动旋转、点击看大图；手势控制是一个可选按钮，默认不开摄像头；低端设备自动进入 lite 模式；访客不能编辑；**页面上不放任何品牌链接**。
- **预览模式**：嵌在控制台的 iframe 里，通过 `postMessage` 接收配置并实时更新。iframe 与控制台**同源**（由服务端在 `admin.{域名}` 下提供查看页构建产物，地址带 `?preview`），双方只接受 `event.origin === location.origin` 的消息。协议：控制台发 `{type:'tree:config', config}`；查看页加载后回 `{type:'tree:ready'}`，配置校验失败时回 `{type:'tree:invalid'}` 并保持当前画面。预览模式跳过开场动画、不播放音乐。
- **低端设备判断**：`hardwareConcurrency ≤ 4` 或 `deviceMemory ≤ 2` 时自动进入 lite；`?lite` 强制开启，`?full` 强制关闭。
- 删除原项目的 `?gift` 分享功能、IndexedDB 存储和设置面板。

---

## 10. 前端应用

> 设计依据（2026-12-08 已确认）：产品说明见 `PRODUCT.md`；视觉规范（令牌、组件、规则）见根目录 `DESIGN.md`；设计稿在 `design/mockups/`（`landing.html`、`console.html`、`ops.html`；2026-12-09 补充 `auth.html`：登录、激活、token 重置、运营登录，`viewer-states.html`：查看页的访问密码（2026-12-18 改为黑屏单输入框）、不存在、未发布、已下线（原开场页已删除，由三维开场动画取代）；P3 补充 `photo-view.html`：查看页的全屏看照片；用浏览器直接打开）；首页的设计方向记录在 `.impeccable/surfaces/design-mockups-landing-html.md`。实现时以这些文件为准。

### 10.1 首页展示页（`apps/landing`）
- 全屏的 3D 示例圣诞树作为背景，加上标语、功能亮点和「进入控制台」按钮。
- 实现（P3）：原生 TS + Vite，直接引入 `@tree/renderer`（懒加载，首屏 JS 约 10KB）；四个主题卡片用 `resolveConfig({ theme })` 切换实时画面。低端设备（同 §9 的判断）、`prefers-reduced-motion` 或没有 WebGL 时只显示静态海报；首屏滚出视口时暂停渲染。
- 「进入控制台」指向 `admin.{当前域名}`；示例地址用当前域名。购买链接来自环境变量 `BUY_URL`：服务端把它写进 `<meta name="tree:buy">`，为空时页面隐藏「去购买」。
- 设计稿里季节说明旁的「了解导出」按钮暂不显示，等导出功能上线（P5）再加。

### 10.2 用户控制台（`apps/console`，`admin.{域名}/`）
- **手机优先，电脑上也要好用**：手机上方是预览、下方是可拖动的设置面板，分组用标签页切换；电脑上左右两栏。
- 设置分组：主题 · 场景（天空/地形/天气/效果）· 树与装饰 · 文字 · 相册 · 音乐 · 站点（子域名、访问密码、访问统计、token 重置、导出）。
- 编辑内容自动保存为草稿；「发布」后才更新线上页面；显示「有未发布的修改」。
- 分享：复制页面链接、生成二维码。
- 显示存储用量（x / 1GB）；开启统计时显示访问次数。
- 设置了停服日期且已到提醒期（2027-01-01 起）时，显示停服横幅和导出入口。
- 页面上可以放指向首页的链接（只在控制台放，展示页不放）。

### 10.3 运营后台（`apps/console` 的 `/ops` 路由）
- **概览**：token 总数和各状态数量、存储总用量、磁盘剩余空间。
- **token**：批量生成（数量 + 批次备注）→ 导出 CSV；按 token 前缀、订单号或子域名搜索；查看重置历史；补发；吊销。
- **站点**：列表（子域名、用户、用量、最后发布时间、状态）；下线或恢复；封禁用户。
- **系统**：设置停服日期、关闭激活、维护敏感词表。

---

## 11. 导出离线包

用户在控制台点「导出」后，服务端流式打包一个 zip：

```
my-christmas-tree/
├─ index.html          ← 双击即可离线打开
├─ app.js              ← 渲染器（经典 script，不用 ES module，兼容 file://）
├─ data.js             ← window.__TREE__ + 照片 base64（file:// 下 WebGL 不能直接读本地图片）
├─ audio/*.mp3|m4a     ← 通过 <audio> 相对路径播放
├─ originals/photos/*  ← 大图原文件，方便用户自己保存
└─ config.json
```

- 离线包同样可以上传到任意静态托管服务继续在线访问。
- 离线包里不包含访问密码。

---

## 12. 停服流程

1. 停服日期 `shutdownAt = 2027-02-28`（2 月 28 日 24 点，北京时间），提醒开始日期 `noticeFrom = 2027-01-01`。两者已用 `ops:settings` 写入线上数据库，也是 `apps/server/src/settings.ts` 里的默认值（数据库里的值优先）。
2. **2027-01-01 起**，控制台显示停服横幅：「本服务将于 X 月 X 日关闭，请及时导出」。查看页和首页不显示。
3. 停服前 7 天关闭新 token 的激活：按 `Date.parse('2027-02-28')`（UTC 零点）往前推 7 天，即北京时间 2027-02-21 08:00。
4. 2 月 28 日当晚手动执行 `deploy/destroy.sh`：停止服务 → 用 `shred` 覆盖后删除数据库、媒体、备份和密钥。服务器与其他服务共用，所以不再写满磁盘覆盖空闲空间（2026-12-09 调整）；Nginx Proxy Manager 配置、服务商快照和 DNS 记录手动删除。

服务说明（激活时必须勾选同意）：数据存放在香港服务器；服务预计 2 月底关闭，关闭后全部数据会被销毁，请提前导出；禁止上传违法内容，违规页面会被下线；token 请妥善保管。

---

## 13. 数据模型（PostgreSQL）

```sql
users(id uuid pk, order_no text, status text,                 -- active | banned
      subdomain_changes int default 0, created_at, activated_at)
tokens(id uuid pk, user_id uuid null, token_hash text unique, token_hint text,  -- 后 4 位
       status text, batch text, created_at, activated_at, revoked_at, replaced_by uuid null)
sessions(id text pk, user_id, expires_at, created_at)
sites(id uuid pk, user_id unique, subdomain text unique, draft_config jsonb,
      published_version_id uuid null, password_hash text null, password_ver int,
      stats_enabled bool default false, view_count bigint default 0,
      status text,                                            -- live | taken_down
      updated_at)
site_versions(id uuid pk, site_id, config jsonb, created_at)
assets(id uuid pk, user_id, kind text,                        -- photo | audio
       bytes bigint, paths jsonb, created_at, referenced bool)
subdomain_holds(subdomain text pk, released_at)
ops_admins(id, username, password_hash, totp_secret)
settings(key text pk, value jsonb)                             -- 停服日期、是否开放激活、敏感词表
```

---

## 14. 仓库结构

```
packages/config     zod schema、默认值、主题预设、敏感词工具（三端共享）
packages/renderer   改造后的 aurora-noel 渲染器
packages/ui         共享的设计令牌 tokens.css 和示意图（控制台、首页共用）
apps/viewer         查看页入口（读取 window.__TREE__）；也用于构建离线包
apps/landing        首页展示页
apps/console        用户控制台 + /ops 运营后台
apps/server         Hono API、Host 路由、媒体服务、导出、定时任务
deploy/             docker-compose.yml、部署和销毁脚本、每日备份、部署手册 README.md（Dockerfile 在仓库根目录）
docs/               设计文档
```

---

## 15. 里程碑

> 2026-12-08 修订：原排期对一个人来说太紧，经用户确认，把开卖当天用不到的功能挪到上线之后。每个里程碑经用户确认后提交，并合回 `main`。

| 阶段 | 时间 | 内容 | 完成标准 |
|---|---|---|---|
| P0 | 12/09 | 搭建 monorepo，导入 aurora-noel，写 TreeConfig schema，渲染器改为由配置驱动 | 用一份 JSON 渲染出和原版一样的效果 |
| P1 | 12/10–12/11 | 参数化 + 4 套主题预设 + 插拔式天空和地形 + 预览模式（postMessage）；同时画 `design/mockups/auth.html`（登录、激活四步、token 重置、运营登录 + TOTP）和 `viewer-states.html`（访问密码页、不存在 / 未发布 / 已下线、开场页），查看页状态页不带品牌 | 切换配置能得到 4 套明显不同的场景；两份新设计稿经用户确认 |
| P2 | 12/11–12/13 | 服务端：数据库、token 登录和激活、子域名（激活时选定）、媒体上传和配额、草稿与发布、Host 路由注入配置、访问密码。开工前在本文补一节 API 路由清单 | 激活后能编辑、发布，并通过子域名访问 |
| P3 | 12/12–12/14 | 用户控制台、运营后台（概览、token、站点）、首页；查看页的全屏看照片界面（先画设计稿；点开才加载大图，§9，2026-12-09 从 P2 挪来） | 完整走通「购买 → 激活 → 定制 → 分享」 |
| P4 | 12/14–12/15 | 部署：Docker 镜像和 Compose、Nginx Proxy Manager 泛域名证书、备份、限流、CSP、上线检查（`deploy/README.md`） | 正式开卖 |
| P5 | 12/16–12/22 | 导出离线包（§11，必须在 2027-01-01 停服提醒前上线） | 导出的 zip 双击能离线打开 |
| 之后 | 12/16 起 | 运营后台「系统」页（停服日期、关闭激活、敏感词编辑；上线时先用 CLI / 配置文件代替）、访问统计、手势控制按钮、子域名改名（3 次上限 + 30 天冷却）、可交互物件（情书彩蛋等） | 持续发布 |
| 停服 | 2027-01-01 起提醒（仅控制台），2/21 08:00 关闭激活，2/28 24 点停服 | 停服横幅 → 关闭激活 → 销毁 | 数据全部清除 |

---

## 16. API 路由清单

> 状态：已确认（2026-12-09）。P2 实现这里标为 P2 的部分；标 P3 的运营接口随运营后台一起做；标「之后」的不在上线范围。

### 16.1 通用约定

- 全部由 `apps/server` 一个 Hono 进程提供，先按 Host 分流（§3.1），再按路径匹配。`APP_DOMAIN` 决定三类 Host；本地开发时 `APP_DOMAIN=localhost`，用 `http://admin.localhost:8787`、`http://alice.localhost:8787` 访问。
- JSON 接口统一用 `application/json`。出错时返回 `{ "error": "<code>" }` 和相应的 HTTP 状态码；界面文案由前端根据 `code` 决定，服务端不返回中文。
- 用户接口从 session cookie 取 `user_id`（§4.4），请求体里不出现归属字段。
- 写操作（POST/PUT/PATCH/DELETE）检查 `Origin` 必须是 `admin.{域名}`，作为 SameSite=Lax 之外的第二层 CSRF 防护。
- 限流在进程内存里计数（只有一台服务器）。

### 16.2 查看页 Host：`{sub}.{域名}`

| 方法 | 路径 | 说明 | 阶段 |
|---|---|---|---|
| GET | `/` | 查站点（§3.2）。按状态返回：正常 → 注入 `window.__TREE__` 的查看页；需要密码 → 密码页 **401**；子域名不存在 → **404**；未发布 → **404**（「还在装扮中」页）；已下线 → **410**。状态页是服务端直接输出的静态 HTML（`viewer-states.html` 的样式），不加载渲染器，也不带品牌 | P2 |
| POST | `/_/unlock` | 表单字段 `password`。正确 → 设置 host-only 签名 cookie（§7，内含密码版本号，有效期 7 天）并 303 回 `/`；错误 → 密码页加错误提示，**401**；超过限流 → **429** 页面 | P2 |
| GET | `/media/{assetId}/{thumb\|large\|audio}` | 只提供**已发布版本里引用到的**资源；有访问密码时同样校验 cookie。带 `Cache-Control: private, max-age=…` | P2 |
| GET | `/_v/*` | 查看页的构建产物（JS、CSS、字体、默认曲目、mediapipe） | P2 |

- 查看页构建改为 `base: '/_v/'`，这样它能和控制台挂在同一个 Host 下（见 16.3 的预览）。
- 子域名的查站点结果缓存在内存 LRU 中（包含已发布配置和它引用的 assetId 集合），发布、下线、改密码时清除。
- 密码页限流：同一 IP + 子域名每分钟 5 次、每小时 30 次。

### 16.3 控制台 Host：`admin.{域名}`

**页面与静态资源**

| 方法 | 路径 | 说明 | 阶段 |
|---|---|---|---|
| GET | `/_v/?preview` | 预览 iframe：同一份查看页构建产物，与控制台同源（§9） | P2 |
| GET | `/media/{assetId}/{size}` | 控制台和预览用：只校验资源属于当前 session 的用户，不要求已发布 | P2 |
| GET | `/`、`/ops`、其他路径 | 控制台 SPA（`apps/console` 构建产物，路径由 `CONSOLE_DIST` 覆盖），未匹配的路径回退到 `index.html`；`/assets/` 下找不到的文件返回 404。HTML 一律 `no-cache`，`assets/` 下带哈希的文件长期缓存 | P3 |

**公开信息**

| 方法 | 路径 | 说明 | 阶段 |
|---|---|---|---|
| GET | `/api/meta` | `{ domain, activationOpen, shutdownAt, noticeFrom }`；登录页用它显示「已停止激活」，控制台用它显示停服横幅 | P2 |

**登录与激活**（§4）

| 方法 | 路径 | 说明 | 阶段 |
|---|---|---|---|
| POST | `/api/auth/login` | `{ token }`。token 状态为 `active` → 创建 session，返回 `{ state: 'ready' }`；为 `unused` → 设置**激活 cookie**（30 分钟有效，只记录 token_id），返回 `{ state: 'activate' }`；token 不存在 → 401 `token_invalid`；已吊销 → 401 `token_revoked`；未激活且激活已关闭 → 403 `activation_closed`；超过限流 → 429 `rate_limited` | P2 |
| GET | `/api/subdomains/{name}` | 实时检查：`{ available: true }`，或 `{ available: false, reason: 'format' \| 'reserved' \| 'taken' \| 'blocked' }`（blocked 表示命中敏感词或在冷却期内）。需要 session 或激活 cookie 才能调用；按 IP 每分钟 60 次 | P2 |
| POST | `/api/activate` | `{ orderNo, subdomain, agreed: true }`，需要激活 cookie。在一个事务里完成：创建 user、绑定 token（改为 active）、用「极光雪山」默认配置建站点草稿。成功后清掉激活 cookie，设置 session，返回 `{ state: 'ready' }`。子域名不可用 → 409 `subdomain_unavailable`，附 `reason`（同实时检查；被别人抢先占用时为 `taken`）；订单号为空 → 400 `invalid_order_no`；未勾选同意 → 400 `not_agreed`；激活 cookie 过期 → 401 `activation_expired` | P2 |
| POST | `/api/auth/logout` | 删除当前 session | P2 |
| POST | `/api/auth/reset-token` | 生成新 token，旧 token 改为 `revoked` 并记录 `replaced_by`；**同时注销这个用户的其他 session**，当前 session 保留。返回 `{ token }`（明文只返回这一次） | P2 |

激活第 2–4 步（订单号、地址、服务说明）在前端逐步填写，最后一次性提交到 `/api/activate`，服务端不保存半成品。

**站点、草稿、发布**

| 方法 | 路径 | 说明 | 阶段 |
|---|---|---|---|
| GET | `/api/site` | `{ subdomain, url, status, draft, published, publishedAt, revision, hasPassword, statsEnabled, viewCount, storage: { used, limit, photos, audio } }`。「有 N 处修改未发布」由前端比较 `draft` 和 `published` 得出 | P2 |
| PUT | `/api/site/draft` | `{ config, revision }`。用 zod schema 校验；`revision` 和服务端不一致 → 409 `draft_conflict`（例如在两个标签页里同时编辑）。保存成功后重新计算资源的引用状态，返回新的 `revision`。控制台在编辑后防抖自动保存 | P2 |
| POST | `/api/site/publish` | 把当前草稿存为 `site_versions` 中的新版本，设为已发布，并清除查看页缓存。页面上的文字（TreeConfig 里的全部文本字段）命中敏感词 → 422 `sensitive_words`，附 `{ fields: [...] }` 指出是哪几项，不发布，并写一条 `events` 记录。保存草稿时不检查 | P2 |
| PUT | `/api/site/password` | `{ password }`（4–32 位）设置或修改访问密码；`{ password: null }` 关闭。每次修改 `password_ver` 加 1，之前下发的 cookie 全部失效 | P2 |
| PATCH | `/api/site/settings` | `{ statsEnabled }` | 之后 |
| PUT | `/api/site/subdomain` | 改名（3 次上限 + 30 天冷却） | 之后 |
| GET | `/api/site/export` | 流式下载离线包 zip（§11） | P5 |

**媒体**（§6）

| 方法 | 路径 | 说明 | 阶段 |
|---|---|---|---|
| POST | `/api/media/photo` | multipart，字段 `thumb` 和 `large`（都是 JPEG，由浏览器生成）。用 magic bytes 校验类型；thumb 不超过 1MB，large 不超过 8MB；超出配额 → 413 `quota_exceeded`。返回 `{ assetId, bytes }`；这时资源还没被引用 | P2 |
| POST | `/api/media/audio` | multipart，字段 `file`（mp3/m4a，不超过 20MB）。返回 `{ assetId, bytes }` | P2 |
| DELETE | `/api/media/{assetId}` | 只能删除草稿和已发布版本都不引用的资源，否则 409 `asset_in_use` | P2 |

- 张数上限（100 张照片、5 首音乐）由 TreeConfig schema 在保存草稿时校验；上传接口只管字节数和配额。
- 定时任务（每小时执行）：删除草稿和已发布版本都不引用、且创建超过 24 小时的资源。配额按 `assets` 表里所有行的字节数计算，所以孤儿文件在被清理前也占配额。

**运营后台**（§4.5、§10.3；接口在 P3 随界面一起做）

| 方法 | 路径 | 说明 | 阶段 |
|---|---|---|---|
| POST | `/api/ops/login` | `{ username, password }` → 设置短期的「待验证」cookie | P3 |
| POST | `/api/ops/totp` | `{ code }` → 设置运营 session（独立的 cookie，有效期 12 小时） | P3 |
| POST | `/api/ops/logout` | | P3 |
| GET | `/api/ops/me` | `{ username }`；未登录 → 401。运营后台进入时用它判断是否显示登录页 | P3 |
| GET | `/api/ops/overview` | token 各状态数量、存储总用量、磁盘剩余空间、最近一次备份、最近动态 | P3 |
| POST | `/api/ops/tokens/batch` | `{ count, batch }` → 直接返回 CSV 下载 | P3 |
| GET | `/api/ops/tokens` | `?q=&status=&cursor=`，q 可以是 token 后 4 位、订单号或子域名 | P3 |
| POST | `/api/ops/tokens/{id}/reissue` | 为这个用户补发新 token，返回明文 | P3 |
| POST | `/api/ops/tokens/{id}/revoke` | | P3 |
| GET | `/api/ops/sites` | `?q=&status=&cursor=`，status 为 `live`、`unpublished`、`taken_down` | P3 |
| POST | `/api/ops/sites/{id}/takedown`、`/restore` | 下线或恢复，并清除查看页缓存；恢复时同时解除对这个用户的封禁 | P3 |
| POST | `/api/ops/users/{id}/ban` | 封禁用户：站点下线，所有 session 和 token 失效 | P3 |
| GET/PUT | `/api/ops/settings` | 停服日期、提醒开始日期、是否开放激活、敏感词表 | 之后 |

### 16.4 命令行（`apps/server` 的脚本）

| 命令 | 说明 |
|---|---|
| `pnpm ops:init` | 创建或重置运营账号：交互式输入用户名（默认 admin）和密码（至少 12 位，输两次），生成新的 TOTP 密钥并在终端显示二维码和 base32 密钥；同时注销所有运营 session。和 `auth.html` 里「验证器丢失时运行 `pnpm ops:init` 重新绑定」的文案一致 |
| `pnpm ops:settings` | 「系统」页上线之前用它设置停服日期、提醒开始日期、是否开放激活，以及导入敏感词表（每行一个）：`--shutdown 2027-02-28 --notice-from 2027-01-01 --activation on\|off --words words.txt`，不带参数时显示当前值 |
| `pnpm ops:tokens --count N --batch "备注"` | 运营后台上线之前用它批量生成 token，输出 CSV |
| `pnpm db:migrate` | 执行数据库迁移（服务启动时也会自动执行） |

### 16.5 对 §13 数据模型的补充

- `sites.revision int`：草稿乐观锁用。
- `assets.site_id`：省略，一个用户只有一个站点，用 `user_id` 即可。`referenced` 改为在保存草稿或发布时重新计算。
- 新增 `events(id, at, kind, user_id null, site_id null, detail jsonb)`：激活、发布、重置 token、敏感词拦截、下线等事件，供运营概览的「最近动态」使用。P2 就开始写入。
- 激活过程不需要新表：激活 cookie 本身就是签名的 `{ tokenId, exp }`。
- 运营登录（P3）：`ops_admins.totp_last_step bigint` 防止验证码重放；新增 `ops_sessions(id, admin_id, expires_at, created_at)`。重新运行 `pnpm ops:init` 会清空所有运营 session。
- 实现：`apps/server/migrations/001_init.sql`、`002_ops.sql`。

### 16.6 敏感词策略（2026-12-09 确认）

命中即拦截，不设人工待审队列：选子域名时命中 → `blocked`；发布时文字命中 → 拒绝发布并指出字段。每次拦截写一条 `events`，运营在概览的「最近动态」里看到。站点状态只有 `live` 和 `taken_down` 两种；运营发现问题页面时手动下线。
