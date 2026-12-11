# 单页自托管部署指南（`local` 分支）

这是一个精简后的单容器圣诞树应用：无需数据库、无需前后台管理页面，启动后访问根路径 `/` 即可浏览 3D 圣诞树，并通过右下角/底部的「装扮」按钮实时调整全部配置、上传照片和背景音乐。

## 1. 一键启动

```bash
cd deploy
docker compose up -d --build
```

默认监听宿主机的 `8787` 端口（可通过 `PORT=9000 docker compose up -d` 覆盖）。所有数据持久化在 `deploy/data/` 目录：

- `deploy/data/config.json`：圣诞树的实时配置（页面上改完自动保存）
- `deploy/data/site.json`：访问密码配置
- `deploy/data/media/`：上传的照片和音乐文件
- `deploy/data/.secret`：Cookie 签名密钥（首次启动自动生成）

## 2. 设置或修改访问密码（热生效，无需重启）

编辑 `deploy/data/site.json`，支持配置两套密码（也兼容旧的 `password` 字段）：

```json
{
  "adminPassword": "admin-password-here",
  "guestPassword": "guest-password-here"
}
```

- **`adminPassword`（完整权限）**：解锁后可浏览圣诞树、打开底部「装扮」侧边面板调整全部配置、上传和删除照片与音乐。
- **`guestPassword`（访客权限）**：解锁后可浏览圣诞树，底部**隐藏「装扮」面板**且服务端拦截配置修改与删除接口，但在「回忆相册」中可以直接上传照片挂到树上。
- 任意一个密码非空时，打开页面会停留在带密码输入框的引导页；未验证前，配置、照片和修改接口全部由服务端拦截。
- 修改任一密码后立即生效，且之前所有已登录的浏览器 Cookie 会自动失效。
- 将两个密码都设为空字符串 `""` 即可恢复免密访问（默认拥有完整权限）。

## 3. 配置 Nginx Proxy Manager 反代

在 Nginx Proxy Manager 中新增一个 **Proxy Host**：

- **Domain Names**：填你的域名（如 `tree.example.com`）
- **Scheme**：`http`
- **Forward Hostname / IP**：填宿主机局域网 IP（或若挂入同一 Docker 网络，直接填 `liteatree-local`）
- **Forward Port**：`8787`
- **SSL**：勾选 Request a new SSL Certificate + Force SSL

容器默认已开启 `TRUST_PROXY=true`，在 HTTPS 反代下会自动为解锁 Cookie 加上 `Secure` 属性。

## 4. 本地开发

```bash
pnpm install
pnpm build
pnpm dev:server   # http://127.0.0.1:8787
pnpm dev:viewer   # http://127.0.0.1:5173（自动代理 /api 和 /media 到 8787）
```
