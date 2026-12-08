---
version: 1
slug: "design-mockups-landing-html"
primary_target: "design/mockups/landing.html"
related_targets: []
---

# 首页展示页（根域名）

模式：Persuade。访客是在第三方平台看到商品、点链接进来的潜在买家（多在手机微信里），或者已经买到 token、要找控制台入口的买家。
任务：一眼看懂「能做出什么样的树」，然后进入控制台（买家）或去购买（访客）。
内容依据：PRODUCT.md；真实素材只有 3D 渲染器本身的画面。不得编造用户数、评价或价格。
设计稿阶段：静态 HTML（design/mockups/landing.html），正式实现时首屏换成实时 3D 渲染。

## Direction contract

THESIS：首屏就是成品本身。一棵真实的 3D 极光树占满整个视口，访客在首屏就能直接换主题，看到这棵树能变成什么样。不做「标题 + 副标题 + 按钮 + 一排功能卡片」那种通用模板。

OWN-WORLD：深夜蓝底 #071420，青绿到紫色的极光，暖金色 #eec999 作为唯一的操作色，Noto Serif SC 粗体做大标题，PingFang 做正文；界面元素是半透明的夜色面板、细发丝线框和胶囊形按钮，和 3D 场景里的灯光属于同一个世界。

STORY：访客先认出「这是一棵属于某个人的圣诞树」，再通过切换主题相信「我也能做出自己的版本」，最后点「进入控制台」，或者往下滚动看三步怎么做、哪些内容可以自定义、服务什么时候结束，再去购买。

FIRST VIEWPORT：全屏 3D 树，树在视觉中心偏右。左侧是衬线大标题「把心意挂在一棵树上」、一句话说明，以及示例地址 alice.christmastree.site；主按钮「进入控制台」放在标题下方。底部横排四个主题切换按钮，当前主题有金色描边；右下角是 100 张照片 / 5 首音乐 / 1GB 三个数字。顶栏只有品牌标识和「已有 token · 登录」。

FORM：四季橱窗（主题切换展示），在 7 个候选结构里排第 6，抽签选中。seed:f3a80b7fc67a054b

FINISH：unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
