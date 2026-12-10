# 部署手册

生产环境跑在香港服务器 `flowpier`（`~/.ssh/config` 里的别名）上，域名 `liteatree.site`。设计见 `docs/ARCHITECTURE.md` §2、§3。

## 拓扑

```
访客 ──443──▶ Nginx Proxy Manager（服务器上已有的容器 flowpier-nginx-1，另一个项目在用，管 80/443 和证书）
                 │  liteatree.site、www.、*.liteatree.site
                 ▼  Docker 网络 flowpier_default
              liteatree-app:8787（Node + Hono，按 Host 分流）
                 │  Docker 网络 liteatree_internal
                 ├─ db       PostgreSQL 17
                 └─ backup   每天 04:00（北京时间）pg_dump，保留 3 份
```

- 我们的容器都不对外开端口，只有 Nginx Proxy Manager 能访问 `liteatree-app`。
- 服务器上的目录：`/srv/liteatree/src`（代码，每次部署整体替换）、`/srv/liteatree/.env`（密钥，只有 root 可读）、`/srv/liteatree/data/{pg,media,backup}`（数据）。
- `liteatree` 命令是 `docker compose -p liteatree …` 的简写，由部署脚本安装到 `/usr/local/bin/liteatree`。

| 文件 | 作用 |
|---|---|
| `Dockerfile`（仓库根目录） | 构建三个前端，再打包服务端（只装生产依赖，用 tsx 直接运行 TypeScript 源码） |
| `deploy/docker-compose.yml` | app、db、backup 三个服务 |
| `deploy/.env.example` | 服务器上 `.env` 的模板 |
| `deploy/deploy.sh` | 在本机运行：把已提交的 HEAD 传到服务器并重新构建 |
| `deploy/server-up.sh` | 在服务器上运行（由 deploy.sh 调用）：建目录、构建镜像、启动 |
| `deploy/backup.sh` | backup 容器里的每日备份循环 |
| `deploy/destroy.sh` | 停服日的销毁脚本 |

## 首次部署

### 1. 服务器上写 `.env`

```bash
ssh flowpier
mkdir -p /srv/liteatree && cd /srv/liteatree
cat > .env <<EOF
APP_DOMAIN=liteatree.site
APP_SECRET=$(openssl rand -base64 48)
POSTGRES_PASSWORD=$(openssl rand -hex 24)
BUY_URL=
DATA_ROOT=/srv/liteatree/data
PROXY_NETWORK=flowpier_default
EOF
chmod 600 .env
```

`BUY_URL` 是首页「去购买」按钮的链接，留空则隐藏按钮；改了之后要重新运行 `liteatree up -d` 才会生效。**`APP_SECRET` 上线后不要再改**：激活 cookie 和访问密码 cookie 都用它签名，改了以后访客要重新输入访问密码。

### 2. 部署代码

在本机仓库根目录运行（必须先提交，脚本会拒绝部署未提交的改动）：

```bash
deploy/deploy.sh
```

第一次构建大约需要几分钟。完成后会列出三个容器，状态都应为 `healthy` 或 `running`。

### 3. DNS（Cloudflare）

1. 域名在 Cloudflare Registrar 购买，NS 已经是 Cloudflare，不用改。
2. 在 Cloudflare 添加三条 A 记录，都指向 `69.8.134.133`，**代理状态都选「仅 DNS」（灰色云朵）**：`@`、`www`、`*`。`admin.liteatree.site` 由 `*` 覆盖。
3. 不要加 AAAA 记录：服务器的 IPv6 入口经过 docker-proxy 转发，服务端看到的访客 IP 会变成网关地址，限流会把所有 IPv6 访客算成同一个人。
4. 在 Cloudflare「我的个人资料 → API 令牌」创建一个令牌，权限为「区域 → DNS → 编辑」，区域资源只选 `liteatree.site`。下一步要用。

### 4. Nginx Proxy Manager

管理界面只监听服务器本机（`127.0.0.1:81`）。在本机开一个 SSH 端口转发，然后在浏览器打开 http://127.0.0.1:8181 ：

```bash
ssh -N -L 8181:127.0.0.1:81 flowpier
```

**Hosts → Proxy Hosts → Add Proxy Host**

- Details
  - Domain Names：`liteatree.site`、`*.liteatree.site`。**不要再加 `www.liteatree.site`**：Let's Encrypt 拒绝在同一张证书里同时申请泛域名和它已覆盖的子域名（报 redundant with a wildcard），`www` 由 `*` 匹配，服务端按首页处理
  - Scheme：`http`，Forward Hostname / IP：`liteatree-app`，Forward Port：`8787`
  - Cache Assets：**关**（服务端自己设置缓存头，`/media` 里有带访问密码的私有文件）
  - Block Common Exploits：开
  - Websockets Support：关
- SSL
  - SSL Certificate：下拉框里选 Request a new Certificate（2.16 版没有单独的申请证书页面；已有的 Host 从列表右侧 ⋮ → Edit → SSL 进入）
  - Force SSL：开，HTTP/2 Support：开
  - HSTS：**关**（服务端已经发送 HSTS 头，这里再开会重复）
  - Use a DNS Challenge：开，DNS Provider：Cloudflare，Credentials File Content 里把示例令牌换成真实令牌：`dns_cloudflare_api_token=<上一步的令牌>`
  - 同意 Let's Encrypt 条款后保存。签发证书需要一两分钟。

已经核对过的默认值：上传大小上限 2000MB（单首音乐最多 20MB）；转发时保留原始 Host，并在 `X-Forwarded-For` 末尾追加访客 IP（服务端开启 `TRUST_PROXY=1` 后取最后一项）。

### 5. 初始化

```bash
ssh flowpier
liteatree exec app tsx src/cli/ops-init.ts            # 运营账号：设置密码，用验证器扫终端里的二维码
liteatree exec app tsx src/cli/settings.ts --shutdown 2027-02-28 --notice-from 2027-01-01   # 已在线上设置；这两个日期也是代码里的默认值
liteatree exec -T app tsx src/cli/settings.ts --words /dev/stdin < words.txt   # 可选：敏感词表，每行一个
liteatree exec -T app tsx src/cli/tokens.ts --count 20 --batch "首批" > tokens.csv
```

停服日期 2027-02-28 指 2 月 28 日 24 点（北京时间）停服，`deploy/destroy.sh` 在当晚手动运行。2027-01-01 起控制台显示停服提醒；查看页和首页不显示。新 token 的激活在 2027-02-21 08:00（北京时间）关闭：代码按 `Date.parse('2027-02-28')`（UTC 零点，即北京时间 2 月 28 日 08:00）往前推 7 天。数据库里没有这两项设置时，服务端使用同样的默认值；数据库里的值优先。

`tokens.csv` 拿到本机后删除服务器上的副本。token 也可以在运营后台 `https://admin.liteatree.site/ops` 生成。

### 6. 上线检查

- [ ] `https://liteatree.site` 显示首页，证书有效；`http://` 会跳转到 `https://`
- [ ] `https://admin.liteatree.site` 用新 token 走完激活四步，能编辑、上传照片和音乐、发布
- [ ] `https://{子域名}.liteatree.site` 打开已发布的页面；设置访问密码后需要输入密码
- [ ] 不存在的子域名显示「这里还没有圣诞树」
- [ ] 运营后台能登录（TOTP），概览里的「最近备份」有时间（每天 04:00 后出现；首次部署时如果已过 04:00 会立即备份一次）
- [ ] 用大陆网络（手机流量 + 微信内打开）访问一次查看页
- [ ] 在服务商后台开启或确认定期快照
- [ ] 测试用的 token 和站点在运营后台作废或下线

## 日常运维

```bash
deploy/deploy.sh                       # 本机：发布新版本（构建期间旧容器继续服务，切换时中断几秒）
liteatree ps                           # 服务器：状态
liteatree logs -f --tail 100 app       # 服务端日志
liteatree logs backup                  # 备份记录
liteatree restart app
docker stats --no-stream               # 内存占用（app 上限 768MB，db 512MB）
```

数据库迁移在服务启动时自动执行。

### 从备份恢复

```bash
ls -l /srv/liteatree/data/backup                       # tree-YYYYMMDD-HHMM.dump
liteatree stop app
liteatree exec backup pg_restore --clean --if-exists -d tree /backup/tree-20261220-0400.dump
liteatree start app
```

备份只包含数据库。照片和音乐在 `/srv/liteatree/data/media`，靠服务商快照兜底（ARCHITECTURE §2）。

## 停服

在停服日运行（会要求输入域名确认，不可恢复）：

```bash
ssh flowpier
bash /srv/liteatree/src/deploy/destroy.sh
```

脚本会停止并删除容器和镜像，用 `shred` 覆盖后删除数据库、照片音乐、备份和 `.env`。这台服务器上还有别的服务在跑，所以脚本**不会**用写满磁盘的办法覆盖空闲空间（那样会让别的服务在几分钟里写不了盘）。

脚本之外还要手动做：

1. Nginx Proxy Manager 里删除 `liteatree.site` 的 Proxy Host 和证书
2. 删除服务商后台里停服前的快照（快照里有用户数据）
3. 删除 Cloudflare 里的 DNS 记录和 API 令牌
