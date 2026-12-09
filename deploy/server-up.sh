#!/usr/bin/env bash
# Runs on the server after deploy/deploy.sh has unpacked the code into /srv/liteatree/src.
# Builds the image and (re)starts the stack. Safe to re-run.
set -euo pipefail
ROOT=${ROOT:-/srv/liteatree}
ENV_FILE=$ROOT/.env
COMPOSE=(docker compose -p liteatree -f "$ROOT/src/deploy/docker-compose.yml" --env-file "$ENV_FILE")

[ -f "$ENV_FILE" ] || { echo "缺少 $ENV_FILE：从 $ROOT/src/deploy/.env.example 复制并填写" >&2; exit 1; }
chmod 600 "$ENV_FILE"
set -a; . "$ENV_FILE"; set +a
for name in APP_DOMAIN APP_SECRET POSTGRES_PASSWORD DATA_ROOT; do
  [ -n "${!name:-}" ] || { echo "$ENV_FILE 里没有填 $name" >&2; exit 1; }
done
docker network inspect "${PROXY_NETWORK:-flowpier_default}" >/dev/null \
  || { echo "找不到 Docker 网络 ${PROXY_NETWORK:-flowpier_default}（Nginx Proxy Manager 的网络）" >&2; exit 1; }

# The app runs as node (uid 1000) and writes media; postgres and the backup job own their own dirs.
mkdir -p "$DATA_ROOT/pg" "$DATA_ROOT/media" "$DATA_ROOT/backup"
chown 1000:1000 "$DATA_ROOT/media"
chmod 700 "$DATA_ROOT"

# `liteatree <compose args>`, e.g. `liteatree ps`, `liteatree logs -f app`, `liteatree exec app tsx src/cli/ops-init.ts`.
cat > /usr/local/bin/liteatree <<WRAP
#!/bin/sh
exec ${COMPOSE[*]} "\$@"
WRAP
chmod 755 /usr/local/bin/liteatree

"${COMPOSE[@]}" build app
"${COMPOSE[@]}" up -d --remove-orphans --wait
docker image prune -f --filter label=project=liteatree >/dev/null
"${COMPOSE[@]}" ps
echo "已部署 $(cat "$ROOT/src/REVISION" 2>/dev/null || echo '?')"
