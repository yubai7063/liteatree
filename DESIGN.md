---
name: 点亮一棵树
description: 深夜极光里的一棵树：夜色面板、发丝线框、暖金唯一操作色，界面与 3D 场景同属一个世界。
colors:
  night-0: "#050e17"
  night-1: "#071420"
  night-2: "#0c1c28"
  night-3: "#11252f"
  night-4: "#183140"
  line: "#bdd9de24"
  line-strong: "#bdd9de40"
  snow: "#f6eedf"
  candlelight: "#fff2db"
  frost: "#b4c3c5"
  mist: "#879a9e"
  gold: "#eec999"
  gold-hi: "#f8dba8"
  gold-ink: "#2a1a08"
  aurora: "#5fd3ae"
  aurora-dim: "#5fd3ae26"
  violet: "#b39af0"
  violet-dim: "#b39af01f"
  ember: "#f2b35b"
  ember-dim: "#f2b35b1f"
  berry: "#ff8a8a"
  berry-dim: "#ff8a8a1c"
typography:
  display:
    fontFamily: "Noto Serif SC, Songti SC, serif"
    fontSize: "clamp(44px, 5.6vw, 82px)"
    fontWeight: 900
    lineHeight: 1.08
    letterSpacing: "0.01em"
  headline:
    fontFamily: "Noto Serif SC, Songti SC, serif"
    fontSize: "clamp(30px, 3.4vw, 46px)"
    fontWeight: 700
    lineHeight: 1.2
  numeral:
    fontFamily: "Noto Serif SC, Songti SC, serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1.1
  brand:
    fontFamily: "Noto Serif SC, Songti SC, serif"
    fontSize: "17px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.06em"
  title:
    fontFamily: "PingFang SC, Microsoft YaHei UI, Noto Sans SC, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: 1.4
  stat:
    fontFamily: "PingFang SC, Microsoft YaHei UI, Noto Sans SC, system-ui, sans-serif"
    fontSize: "26px"
    fontWeight: 600
    lineHeight: 1.2
    fontFeature: "\"tnum\""
  body:
    fontFamily: "PingFang SC, Microsoft YaHei UI, Noto Sans SC, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.55
  body-long:
    fontFamily: "PingFang SC, Microsoft YaHei UI, Noto Sans SC, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.8
  label:
    fontFamily: "PingFang SC, Microsoft YaHei UI, Noto Sans SC, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
  hint:
    fontFamily: "PingFang SC, Microsoft YaHei UI, Noto Sans SC, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: 1.5
  mono:
    fontFamily: "ui-monospace, SF Mono, Menlo, monospace"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  s: "8px"
  m: "10px"
  base: "12px"
  card: "14px"
  frame: "18px"
  pill: "999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
  "7": "28px"
  gutter: "clamp(16px, 4vw, 56px)"
  section: "clamp(80px, 12vw, 150px)"
components:
  button-primary:
    backgroundColor: "{colors.gold}"
    textColor: "{colors.gold-ink}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "38px"
  button-primary-hover:
    backgroundColor: "{colors.gold-hi}"
    textColor: "{colors.gold-ink}"
  button-hero:
    backgroundColor: "{colors.gold}"
    textColor: "{colors.gold-ink}"
    rounded: "{rounded.pill}"
    padding: "0 30px"
    height: "56px"
  button-secondary:
    backgroundColor: "{colors.night-3}"
    textColor: "{colors.snow}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "38px"
  button-secondary-hover:
    backgroundColor: "{colors.night-4}"
    textColor: "{colors.snow}"
  button-quiet:
    backgroundColor: "transparent"
    textColor: "{colors.frost}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "38px"
  button-danger:
    backgroundColor: "{colors.berry-dim}"
    textColor: "{colors.berry}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "38px"
  button-sm:
    rounded: "{rounded.pill}"
    padding: "0 12px"
    height: "32px"
    typography: "{typography.label}"
  input:
    backgroundColor: "{colors.night-0}"
    textColor: "{colors.snow}"
    rounded: "{rounded.s}"
    padding: "0 14px"
    height: "42px"
  segmented:
    backgroundColor: "{colors.night-0}"
    textColor: "{colors.frost}"
    rounded: "{rounded.m}"
    padding: "3px"
  segmented-active:
    backgroundColor: "{colors.night-4}"
    textColor: "{colors.gold-hi}"
    rounded: "{rounded.s}"
    height: "34px"
  chip:
    backgroundColor: "transparent"
    textColor: "{colors.frost}"
    rounded: "{rounded.pill}"
    padding: "0 12px"
    height: "32px"
  chip-selected:
    backgroundColor: "{colors.night-4}"
    textColor: "{colors.gold-hi}"
  badge-live:
    backgroundColor: "{colors.aurora-dim}"
    textColor: "{colors.aurora}"
    rounded: "{rounded.pill}"
    padding: "0 10px"
    height: "24px"
  badge-info:
    backgroundColor: "{colors.violet-dim}"
    textColor: "{colors.violet}"
    rounded: "{rounded.pill}"
    padding: "0 10px"
    height: "24px"
  badge-warn:
    backgroundColor: "{colors.ember-dim}"
    textColor: "{colors.ember}"
    rounded: "{rounded.pill}"
    padding: "0 10px"
    height: "24px"
  badge-bad:
    backgroundColor: "{colors.berry-dim}"
    textColor: "{colors.berry}"
    rounded: "{rounded.pill}"
    padding: "0 10px"
    height: "24px"
  panel:
    backgroundColor: "{colors.night-2}"
    textColor: "{colors.snow}"
    rounded: "{rounded.base}"
    padding: "20px"
  nav-item:
    backgroundColor: "transparent"
    textColor: "{colors.frost}"
    rounded: "{rounded.m}"
    padding: "0 12px"
    height: "40px"
  nav-item-active:
    backgroundColor: "{colors.night-3}"
    textColor: "{colors.gold-hi}"
  theme-card:
    backgroundColor: "{colors.night-3}"
    textColor: "{colors.snow}"
    rounded: "{rounded.base}"
  switch-on:
    backgroundColor: "{colors.aurora}"
    rounded: "{rounded.pill}"
    width: "44px"
    height: "26px"
---

# Design System: 点亮一棵树

## Overview

**Creative North Star: "雪夜里亮着的那扇窗"**

整个系统住在一个冬夜里。页面底色是极光下的深海军蓝，界面不是贴在场景上的另一层皮肤，而是场景里的物件：半透明的夜色面板像窗玻璃，发丝细的冷色线框像霜，唯一会发光的是暖金色，像窗里的烛光。人们多半在夜里、在微信里、在手机上打开它，所以暗色不是风格选择，而是环境本身。

三个界面共用同一套材料，但音量不同。首页（Persuade）让 3D 树占满视口，衬线大标题压在场景暗部上，靠渐变遮罩保证可读；控制台和运营后台（Operate）把场景收进一个舞台或彻底退场，用分层的夜色面板、13–14px 的无衬线正文和密排的表单把清晰度放在第一位。衬线只在品牌和大标题出现，操作界面里几乎全是无衬线。

色彩以「一盏灯」为原则：金色是唯一的操作和选中色，状态色（青绿、紫、琥珀、莓红）只出现在小面积的徽标、圆点和提示条里，从不做大块底色。

**Key Characteristics:**
- 深夜蓝的五级夜色阶（night-0 到 night-4）构成全部表面层次，靠明度递进而非阴影区分层级
- 暖金是唯一操作色：主按钮、选中描边、进度填充、当前导航文字
- 发丝线框（约 14%–25% 不透明度的冷霜色）代替实线分隔
- 胶囊形按钮、徽标、标签；8–18px 的柔和圆角用于面板和图像
- Noto Serif SC 只用于品牌字标、展示标题和展示数字；界面一律 PingFang / 系统无衬线
- lucide 线性图标，1.75 描边，16 / 18 / 22px 三档

## Colors

一片偏青的深夜蓝底，配一盏暖金色的灯，再加四种只在小处出现的极光状态色。

### Primary
- **烛光金 Candle Gold**（`gold`）：唯一的操作色。主按钮渐变的主体、选中主题卡的描边、焦点环、滑杆、进度条和存储条的填充。
- **高光金 Gold Highlight**（`gold-hi`）：金色的亮端。主按钮渐变顶部、选中态的文字（分段控件、导航、标签页）、数值输出。
- **金上墨 Gold Ink**（`gold-ink`）：金色按钮上的文字色，深棕而非纯黑，保持暖调。

### Secondary
- **极光青 Aurora Teal**（`aurora`，淡底 `aurora-dim`）：在线、已激活、成功；开关的开启态；存储条中「音乐」的第二段。是场景里极光的颜色，因此代表「活着」。

### Tertiary
- **极光紫 Aurora Violet**（`violet`，淡底 `violet-dim`）：信息类状态，如「发布」事件徽标。
- **余烬琥珀 Ember**（`ember`，淡底 `ember-dim`）：警告与有效期提醒：停服横幅、「有未发布修改」、批量生成的注意事项、敏感词拦截。
- **莓果红 Berry**（`berry`，淡底 `berry-dim`）：危险与失败：吊销、封禁、删除按钮。

### Neutral
- **最深夜 Night 0**（`night-0`）：页面最底层、输入框和分段控件的凹陷底、运营后台侧栏。
- **夜空 Night 1**（`night-1`）：主背景、控制台顶栏和标签栏。
- **夜色面板 Night 2**（`night-2`）：面板、卡片、设置区底色。
- **面板上的控件 Night 3**（`night-3`）：面板内的按钮、音轨行、分享卡、选中的导航底。
- **悬停 Night 4**（`night-4`）：悬停和选中的底色。
- **霜线 Line**（`line`）与 **重霜线 Line Strong**（`line-strong`）：分隔线和控件描边。`line` 用于区块分隔，`line-strong` 用于可交互控件的边框。
- **雪白 Snow**（`snow`）：主文字，带一点暖意的米白，不用纯白。
- **烛光白 Candlelight**（`candlelight`）：衬线标题专用的更暖的白，压在 3D 场景上时与金色同调。
- **霜灰 Frost**（`frost`）：次要文字、表单标签、说明段落。
- **雾灰 Mist**（`mist`）：辅助文字、提示、表头、未激活图标。

### Named Rules
**The One Lamp Rule.** 金色是夜里唯一的灯。任何可点击的主操作、任何「当前选中」都用金色；其他颜色不得冒充操作色。一屏里只有一个金色实心按钮。

**The Status Is Small Rule.** 青、紫、琥珀、莓红只以文字色 + 同色约 12%–15% 透明度淡底出现（徽标、圆点、提示条、图标圆）。不做大块填充，不做按钮实底。

**The No Pure Black, No Pure White Rule.** 最深是 `night-0`，最亮的正文是 `snow`；纯白只留给二维码底和照片上的叠字。

## Typography

**Display Font:** Noto Serif SC（回退 Songti SC, serif），按页面需要加载 600 / 700 / 900 字重
**Body Font:** PingFang SC（回退 Microsoft YaHei UI, Noto Sans SC, system-ui）
**Label/Mono Font:** ui-monospace（回退 SF Mono, Menlo）

**Character:** 衬线粗体承担「礼物」和「仪式感」，像贺卡上的烫金字；无衬线承担「好用」，安静、紧凑、不抢戏。两者分工严格，不混用。

### Hierarchy
- **Display**（900，clamp(44px, 5.6vw, 82px)，1.08）：首页首屏标题，只此一处。用 `candlelight`，关键词可染 `gold`，压在场景上时带柔和文字阴影。
- **Headline**（700，clamp(30px, 3.4vw, 46px)，1.2）：首页各段标题；控制台预览里的祝福语标题（40px，手机 26px）。
- **Numeral**（衬线 700，22–34px）：首页的「100 / 5 / 1GB」事实数字、三步流程的序号、倒计时数字。衬线数字是展示用的，不用于数据表。
- **Brand**（衬线 700，16–20px，字距 0.05–0.08em）：品牌字标「点亮一棵树」，配一个金色细圈图标。
- **Title**（无衬线 600，15–20px）：面板标题、设置分组标题、运营后台页头、列表项标题。
- **Stat**（无衬线 600，26px，等宽数字）：运营后台概览的计数。数据数字一律无衬线 + `tabular-nums`。
- **Body**（400，14px，1.55）：控制台和后台的默认正文。
- **Body Long**（400，16px，1.8）：首页说明段落，行宽 30–34em。
- **Label**（400，13px）：表单标签、按钮小号、提示条、表格正文（13.5px）。
- **Hint**（400，12px）：说明、徽标文字、表头、标签栏文字。
- **Mono**（13–15px）：只用于子域名地址、token、订单号、配置值。

### Named Rules
**The Serif Is Ceremony Rule.** 衬线只给品牌、展示标题和展示数字。按钮、表单、表格、导航、正文一律无衬线；运营后台里衬线只出现在侧栏字标上。

**The Mono Is Data Rule.** 等宽字体只出现在机器生成或要逐字核对的字符串上（`alice.christmastree.site`、token、订单号）。等宽字不做装饰。

## Layout

- **首页**：首屏 `100svh`（最小 640px，最大 1100px），场景图铺满，文字在左侧、树在中偏右，左侧和底部叠深色渐变遮罩保证可读。内容区容器 `min(1180px, 100% - 32px)`，段落上下留白 `section` 尺度；两栏网格在 860px 以下合并为单栏。左右外边距用 `gutter`（手机端 16px）。
- **控制台**：顶栏 60px（手机 56px）+ 可选停服横幅 + 主体。桌面为「3D 舞台 | 468px 设置面板」，面板内再分 84px 竖向标签栏与内容区。1023px 以下变为上方 42vh 预览、下方抽屉式面板（顶部 18px 圆角、拖拽把手、标签栏改为横向滚动）。
- **运营后台**：232px 侧栏 + 主区，主区页头 64px 吸顶并带模糊；内容最宽 1320px，内边距 28px，区块间距 24px。900px 以下侧栏变为顶部横向导航，表格改为堆叠卡片行。
- **节奏**：控件内部以 4 的倍数为主（4 / 8 / 12 / 16 / 20 / 24 / 28），表单字段间距 8px，设置分组之间 20px 并以发丝线分隔。
- **断点**：860px（首页）、900px（运营后台）、1023px（控制台）。手机端左右留白 16px，不允许横向滚动页面（横向滚动只限主题卡条和标签栏）。

## Elevation & Depth

深度主要靠夜色阶的明度递进：`night-0` 最深（凹陷的输入、侧栏），`night-1` 主背景，`night-2` 面板，`night-3` 面板里的控件，`night-4` 悬停与选中。分隔靠发丝线而非阴影。阴影只用于两类东西：浮在 3D 场景上的物件（大按钮、照片框、手机样机、悬浮控制条）和手机端从下方升起的设置抽屉。浮在场景上的半透明面板用 `backdrop-filter: blur(8–10px)`。

### Shadow Vocabulary
- **Button lift**（`box-shadow: 0 6px 16px -8px #000c`）：金色主按钮的落影。
- **Hero lift**（`box-shadow: 0 0 0 1px #fff3d980 inset, 0 14px 30px -12px #000d`）：首页大号主按钮，带一圈内高光。
- **Frame drop**（`box-shadow: 0 30px 80px -30px #000`）：首页里的场景画框、手机样机。
- **Sheet rise**（`box-shadow: 0 -12px 30px #0008`）：手机端控制台设置抽屉。
- **Selected ring**（`box-shadow: 0 0 0 1px var(--gold)`）：选中的主题卡、色板，与金色描边配合成 2px 视觉宽度。

### Named Rules
**The Tonal First Rule.** 面板与面板之间不加阴影，用夜色阶和发丝线分层。阴影只属于浮在场景上的东西。

## Shapes

形状语言是「胶囊 + 柔角」。所有按钮、徽标、筛选标签、开关、悬浮控制条、地址条都是全胶囊（`pill`）。容器按尺寸递增圆角：输入框 8px（`s`），导航项、分段控件、音轨行、缩略图 10px（`m`），面板和主题卡 12px（`base`），首页主题卡 14px（`card`），首页大画框、提示大框和手机抽屉 18px（`frame`）。圆形只用于品牌字标的金色细圈、列表图标圆、色板和播放按钮。边框一律 1px 发丝线；上传区用 1.5px 虚线，首页示例地址用 1px 青色虚线。

## Components

### Buttons
暖、圆、克制：一颗金色的主按钮，其余都退到夜色里。
- **Shape:** 全胶囊（`pill`），默认高 38px，小号 32px，首页大号 56px（手机 52px）。
- **Primary:** 自上而下 `gold-hi` 到深一点的金的竖向渐变，`gold-ink` 文字，600 字重（首页大号 700、字距 0.08em），无边框，带 Button lift。
- **Hover / Focus:** 背景与边框色 0.18s 过渡（`ease`）；主按钮悬停整体提亮，首页大号上移 1px。焦点一律 2px `gold` 外描边，偏移 2px。
- **Secondary:** `night-3` 底 + `line-strong` 边框，悬停到 `night-4`。
- **Quiet:** 透明无边框，`frost` 文字，悬停时出现 `night-3` 底。用于表格行内操作、图标按钮。
- **Danger:** `berry` 文字 + `berry-dim` 底 + 莓红半透明边框；永远不是实底。
- **Hero pill（首页顶栏「已有 token · 登录」）:** 透明夜色底 + 金色半透明边框 + 模糊，浮在场景上。

### Chips
- **Style:** 32px 胶囊，透明底，`line-strong` 边框，`frost` 文字。
- **State:** 选中为 `night-4` 底 + `gold-hi` 文字 + 金色半透明边框。用于运营后台的筛选。

### Badges
- 24px 胶囊，12px 文字，前置一个 6px 同色圆点。`live`（青）、`info`（紫）、`warn`（琥珀）、`bad`（莓红）、`idle`（雾灰，`night-3` 底）。导航里的计数徽标去掉圆点、缩为 20px。

### Cards / Containers
- **Corner Style:** 12px（`base`）；首页大框 18px。
- **Background:** `night-2`；面板内嵌的卡（分享卡、音轨行）用 `night-3`。
- **Shadow Strategy:** 无阴影，见 Elevation & Depth。
- **Border:** 1px `line`；面板头部和区块之间以 `line` 分隔。
- **Internal Padding:** 20px（头部 16px × 20px）；控制台内容区 24px（手机 16–18px）。

### Inputs / Fields
- **Style:** 高 42px，`night-0` 凹陷底，1px `line-strong` 边框，8px 圆角，左右 14px；多行文本最小 96px、行高 1.6。占位符为偏暗的雾灰。标签 13px `frost` 在上，提示 12px `mist` 在下，间距 8px。
- **Focus:** 边框变为 `gold`，不加光晕。
- **Segmented:** `night-0` 底 + `line` 边框 + 3px 内边距，选中段为 `night-4` 底、`gold-hi` 文字和一圈金色半透明内描边。
- **Switch:** 44 × 26 胶囊，关为深灰青，开为 `aurora`，滑块 0.2s `ease` 位移。
- **Range / Swatch:** 滑杆用 `gold` 作为强调色，数值输出为 `gold-hi`；色板为 36px 圆，选中时 2px 金环。

### Navigation
- **控制台标签栏:** 竖向，图标在上、12px 文字在下；默认 `mist`，悬停 `snow` + `night-3`，选中 `gold-hi` + `night-4`。手机端改为横向滚动。
- **运营后台侧栏:** 40px 高的行，图标 + 文字，9–10px 圆角；默认 `frost`，悬停 `night-2`，当前页 `night-3` 底 + `gold-hi` 文字。底部是带 `aurora` 盾牌图标的 TOTP 状态。
- **顶栏:** 左侧品牌字标，接一个胶囊形等宽地址条（可复制），右侧次要按钮 + 唯一一个金色「发布」。

### Notice Strip
有效期与停服提醒的统一样式：`ember-dim` 底，琥珀图标，暖米色文字，右侧是 `gold-hi` 下划线链接（如「导出离线包」）。在控制台是顶部通栏，在运营后台是圆角 10px 的提示块，在首页是 18px 圆角大框配琥珀图标圆。

### Theme Card
主题切换卡：上方是场景缩略图，下方 14px 名称行。默认 `line-strong` 边框；选中为金色描边 + 1px 金色外环，名称变金。首页版本浮在场景上，半透明夜色底、悬停上移 3px。

### Scene Stage
3D 场景（设计稿阶段为渲染图）作为舞台：所有叠在它上面的文字都靠左侧和底部的深色渐变遮罩与柔和文字阴影保证对比度；叠在上面的控件用半透明夜色底 + 模糊 + 发丝线。

## Do's and Don'ts

### Do:
- **Do** 把 `gold` 留给主操作和「当前选中」，每屏只放一个金色实心按钮。
- **Do** 用 `night-0` 到 `night-4` 的明度递进来分层，用 `line` / `line-strong` 发丝线分隔。
- **Do** 让状态色以「文字色 + 同色淡底 + 圆点」的徽标形式出现。
- **Do** 所有按钮、徽标、标签用全胶囊；容器圆角按 8 / 10 / 12 / 18px 随尺寸递增。
- **Do** 在场景上叠字时加深色渐变遮罩，保证文字对比度。
- **Do** 数据数字用无衬线 + `tabular-nums`；地址、token、订单号用等宽字体。
- **Do** 图标统一用 lucide，1.75 描边、圆头圆角，16 / 18 / 22px。
- **Do** 焦点统一为 2px `gold` 外描边、2px 偏移；在 `prefers-reduced-motion` 下关闭过渡。

### Don't:
- **Don't** 把青、紫、琥珀或莓红做成按钮实底或大面积背景。
- **Don't** 在按钮、表单、表格、导航里用衬线字。
- **Don't** 用纯黑底或纯白正文；纯白只用于二维码底和照片叠字。
- **Don't** 给平铺在夜色背景上的面板加投影；阴影只属于浮在场景上的物件和手机抽屉。
- **Don't** 在等宽字体里放普通文案或标题。
- **Don't** 在查看页（用户的树）上放任何品牌链接或品牌字标。
