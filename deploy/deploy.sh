#!/usr/bin/env bash
# Ships the committed HEAD to the server and rebuilds there: deploy/deploy.sh [ssh-host] (default flowpier).
# Uncommitted changes are refused so what runs is always a commit.
set -euo pipefail
HOST=${1:-${DEPLOY_HOST:-flowpier}}
ROOT=/srv/liteatree
cd "$(git rev-parse --show-toplevel)"
if [ -n "$(git status --porcelain)" ]; then
  echo '有未提交的改动，先提交再部署。' >&2
  exit 1
fi
rev=$(git rev-parse --short HEAD)
echo "→ $HOST: $rev $(git log -1 --format=%s)"
git archive --format=tar HEAD | ssh "$HOST" "set -e
  mkdir -p $ROOT && rm -rf $ROOT/src.new && mkdir $ROOT/src.new
  tar -x -C $ROOT/src.new
  echo $rev > $ROOT/src.new/REVISION
  rm -rf $ROOT/src.old && { [ ! -d $ROOT/src ] || mv $ROOT/src $ROOT/src.old; } && mv $ROOT/src.new $ROOT/src"
ssh "$HOST" "bash $ROOT/src/deploy/server-up.sh"
