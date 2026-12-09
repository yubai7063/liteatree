#!/usr/bin/env bash
# Shutdown day (ARCHITECTURE §12 step 4). Run on the server as root: bash /srv/liteatree/src/deploy/destroy.sh
# Stops the stack, overwrites then deletes every file of ours (database, media, backups, secrets), and removes
# the containers, network and image. Irreversible.
#
# The server is shared with other services, so this does not fill the whole disk to wipe free space (that would
# starve them of disk for minutes). Our own files are overwritten in place with shred before deletion instead.
# Still manual afterwards (deploy/README.md): the Nginx Proxy Manager proxy host and certificate, the provider's
# snapshots, and the DNS records.
set -euo pipefail
ROOT=${ROOT:-/srv/liteatree}
ENV_FILE=$ROOT/.env
[ -f "$ENV_FILE" ] || { echo "找不到 $ENV_FILE" >&2; exit 1; }
set -a; . "$ENV_FILE"; set +a

echo "将永久销毁 ${APP_DOMAIN} 的全部数据：数据库、照片和音乐、备份、密钥（$DATA_ROOT、$ROOT）。"
read -r -p "确认请输入域名 ${APP_DOMAIN}：" answer
[ "$answer" = "$APP_DOMAIN" ] || { echo '已取消。'; exit 1; }

docker compose -p liteatree -f "$ROOT/src/deploy/docker-compose.yml" --env-file "$ENV_FILE" down --remove-orphans --rmi all
docker image rm -f liteatree-app:latest 2>/dev/null || true

echo '覆盖并删除数据文件……'
find "$DATA_ROOT" -type f -exec shred -n 1 -z -u {} +
shred -n 1 -z -u "$ENV_FILE"
rm -rf "$DATA_ROOT" "$ROOT" /usr/local/bin/liteatree
docker builder prune -af --filter label=project=liteatree >/dev/null 2>&1 || true
echo '完成。别忘了：删除 Nginx Proxy Manager 里的代理和证书、服务商快照、Cloudflare DNS 记录。'
