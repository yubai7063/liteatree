# 点亮一棵树 · 架构设计文档

> 状态：已确认（2026-12-08） · 适用范围：2026 圣诞季（运营至 2027 年 2 月底）

基于开源项目 [aurora-noel](https://github.com/wdaaaa/aurora-noel)（MIT）改造：把单机版 3D 极光圣诞树改造成**高度可配置的渲染器**，并在其上构建一个**邀请制多用户托管平台**。每个用户凭 secret-token 登录控制台，定制自己的圣诞树，并绑定 `{name}.{域名}` 二级域名对外访问。

---

## 1. 目标与非目标

**目标**
- 每个 token 对应一个圣诞树页面、一个二级域名、1GB 存储空间。
- 用户只面对网页控制台：编辑、预览、发布、导出，所有技术细节由平台完成。
- 大陆访问者可稳定打开页面（香港服务器）。
- 季节性运营：12/15 上线 V1，2 月底停服并销毁全部数据，用户可提前导出离线包。

**非目标（V1）**
- 用户绑定自有域名（Custom Hostnames）。
- 视频、多页面、多语言。
- 服务器外的异地备份、横向扩展、图片自动审核。

---

## 2. 关键决策汇总

| 领域 | 决策 |
|---|---|
| 运营周期 | 12/15 上线 V1，之后持续追加功能；12/28 起提醒停服；服务器撑到 2027 年 2 月底，到期执行销毁脚本 |
| 服务器 | 香港机房（不经过阿里云/腾讯云），从小配置起步，按需升级；全部数据存本地磁盘 |
| 域名 / DNS | 在 NameSilo 注册通用后缀域名（如 `.site`，不用 `.top`）；NS 改到 Cloudflare，**只做 DNS 解析，不开代理**。域名尚未购买，代码里一律读环境变量 `APP_DOMAIN`，不写死（设计稿里的 `christmastree.site` 只是占位）；本地开发用 `APP_DOMAIN=localhost`，子域名走 `*.localhost` |
| 证书 | Caddy 通过 Cloudflare DNS API 做 DNS-01 验证，自动签发 `*.{域名}` 泛域名证书 |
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
              │ Caddy  :443  泛域名证书（DNS-01 / Cloudflare）             │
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

停服日期前 7 天关闭新 token 的激活。

### 4.4 隔离
- 所有 API 都从 session 取 `user_id`，不接受客户端传入的归属字段。
- 媒体存在 `/data/media/u/{userId}/` 下，资源 ID 用随机 UUID；读取时校验资源属于这个站点。
- 用户配置只作为数据渲染：文本全部转义，不允许 HTML 或 JS；上传文件类型白名单，禁止 SVG。
- 查看页设置严格的 CSP。

### 4.5 运营后台
- 入口 `admin.{域名}/ops`，用独立的超级管理员账号登录，需要 **TOTP 二次验证**。
- 账号通过 CLI 初始化：`pnpm ops:init`。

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
| 照片 | **在浏览器端处理**：纠正方向、去掉 EXIF/GPS，生成**缩略图**（长边 512px，WebP q0.82，用于 3D 相框）和**大图**（长边 2560px，WebP q0.9，用于全屏查看）；不保存原图；最多 100 张，可以排序，每张可加说明 |
| 音乐 | mp3 / m4a，单首不超过 20MB，最多 5 首，组成播放列表 |
| 视频 | V1 不支持 |
| 配额 | 每个用户 1GB，按实际存储的字节数计算（缩略图 + 大图 + 音频） |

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
  version: 1
  theme: 'aurora-peaks' | 'starry-night' | 'twilight-town' | 'golden-candle'
  sky:     { type: 'aurora' | 'starfield' | 'gradient', colors: string[], starDensity: number }
  terrain: { type: 'mountains' | 'forest' | 'town' | 'none', palette: string[], fog: { color, near, far } }
  tree:    { primary, accent, needles: 'spruce' | 'frost' | 'emerald', particles: number,
             topper: 'star' | 'snowflake' | 'heart' }
  decor:   { boxes, bells, boxColors: [string, string], bellColor, garland: 'warm' | 'candy' | 'ice' }
  weather: { snow: 0..1 }
  effects: { bloom: 0..1 }
  text:    { pageTitle, name, message, introText,
             countdown: { enabled, target: 'christmas' | ISODate, label } }
  gallery: { photos: [{ assetId, caption }] }          // 顺序即展示顺序
  audio:   { tracks: [{ assetId | 'default', title }] }
}
```

站点级设置（不属于 TreeConfig）：子域名、访问密码、是否开启访问统计（**默认关闭**）。

### 8.1 主题预设（V1）
1. **极光雪山**：原版风格。
2. **星空静夜**。
3. **暮色小镇**。
4. **暖金烛光**。

### 8.2 V1 之后的计划
- 更多天空和地形种类、树形、相框风格、字体。
- **可交互物件扩展点**：渲染器预留 `interactables` 接口，用于实现「树里藏一封情书，点击后弹出情书页」这类彩蛋，以及更多粒子效果。

---

## 9. 渲染器改造（`packages/renderer`）

- 把原项目写死在代码里的颜色和参数（`sky.js` 的 GLSL、`drawTerrain`、`scene.js` 的雾和灯光、`tree.js` 的针叶/灯串/星星、`gallery.js` 的相框材质）全部改成由 TreeConfig 驱动。
  - **可以实时生效的参数**（颜色、雾、辉光、雪量）改成 uniform 或材质属性，修改后立即更新。
  - **需要重建的参数**（天空类型、地形类型、粒子数、树顶装饰）改变时，销毁并重建对应的 mesh。
- 天空和地形改成插拔式模块，每个模块实现同一个接口：`{ object, update(cfg), tick(t), dispose() }`。
- 对外 API：`createWorld(el, config, { mode: 'view' | 'preview' })`、`world.apply(config)`、`world.dispose()`。
- 相册改为先加载缩略图，点击后再加载大图。
- **查看模式**：保留开场页「轻点进入」（同时解锁音乐播放）、树/星光两种模式、拖动旋转、点击看大图；手势控制是一个可选按钮，默认不开摄像头；低端设备自动进入 lite 模式；访客不能编辑；**页面上不放任何品牌链接**。
- **预览模式**：嵌在控制台的 iframe 里，通过 `postMessage` 接收配置并实时更新。iframe 与控制台**同源**（由服务端在 `admin.{域名}` 下提供查看页构建产物，地址带 `?preview`），双方只接受 `event.origin === location.origin` 的消息。协议：控制台发 `{type:'tree:config', config}`；查看页加载后回 `{type:'tree:ready'}`，配置校验失败时回 `{type:'tree:invalid'}` 并保持当前画面。预览模式跳过开场页、不播放音乐。
- **低端设备判断**：`hardwareConcurrency ≤ 4` 或 `deviceMemory ≤ 2` 时自动进入 lite；`?lite` 强制开启，`?full` 强制关闭。
- 删除原项目的 `?gift` 分享功能、IndexedDB 存储和设置面板。

---

## 10. 前端应用

> 设计依据（2026-12-08 已确认）：产品说明见 `PRODUCT.md`；视觉规范（令牌、组件、规则）见根目录 `DESIGN.md`；设计稿在 `design/mockups/`（`landing.html`、`console.html`、`ops.html`；2026-12-09 补充 `auth.html`：登录、激活、token 重置、运营登录，`viewer-states.html`：查看页的访问密码、不存在、未发布、已下线和开场页；用浏览器直接打开）；首页的设计方向记录在 `.impeccable/surfaces/design-mockups-landing-html.md`。实现时以这些文件为准。

### 10.1 首页展示页（`apps/landing`）
- 全屏的 3D 示例圣诞树作为背景，加上标语、功能亮点和「进入控制台」按钮。

### 10.2 用户控制台（`apps/console`，`admin.{域名}/`）
- **手机优先，电脑上也要好用**：手机上方是预览、下方是可拖动的设置面板，分组用标签页切换；电脑上左右两栏。
- 设置分组：主题 · 场景（天空/地形/天气/效果）· 树与装饰 · 文字 · 相册 · 音乐 · 站点（子域名、访问密码、访问统计、token 重置、导出）。
- 编辑内容自动保存为草稿；「发布」后才更新线上页面；显示「有未发布的修改」。
- 分享：复制页面链接、生成二维码。
- 显示存储用量（x / 1GB）；开启统计时显示访问次数。
- 设置了停服日期且已到提醒期（12/28 起）时，显示停服横幅和导出入口。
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

1. 运营后台设置停服日期（预计 2027 年 2 月底）。
2. **12/28 起**，控制台显示停服横幅：「本服务将于 X 月 X 日关闭，请及时导出」。查看页不显示。
3. 停服前 7 天关闭新 token 的激活。
4. 停服日执行 `scripts/destroy.sh`：停止服务 → 删除数据库卷和 `/data` → 覆盖磁盘空闲空间。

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
apps/viewer         查看页入口（读取 window.__TREE__）；也用于构建离线包
apps/landing        首页展示页
apps/console        用户控制台 + /ops 运营后台
apps/server         Hono API、Host 路由、媒体服务、导出、定时任务
deploy/             docker-compose.yml、Caddyfile、destroy.sh、backup cron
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
| P3 | 12/12–12/14 | 用户控制台、运营后台（概览、token、站点）、首页 | 完整走通「购买 → 激活 → 定制 → 分享」 |
| P4 | 12/14–12/15 | 部署：Caddy 泛域名证书、备份、限流、CSP、上线检查 | 正式开卖 |
| P5 | 12/16–12/22 | 导出离线包（§11，必须在 12/28 停服提醒前上线） | 导出的 zip 双击能离线打开 |
| 之后 | 12/16 起 | 运营后台「系统」页（停服日期、关闭激活、敏感词编辑；上线时先用 CLI / 配置文件代替）、访问统计、手势控制按钮、子域名改名（3 次上限 + 30 天冷却）、可交互物件（情书彩蛋等） | 持续发布 |
| 停服 | 12/28 起提醒，约 2/28 | 停服横幅 → 关闭激活 → 销毁 | 数据全部清除 |
