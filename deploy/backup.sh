#!/bin/sh
# Daily database dump (ARCHITECTURE §2): once a day after BACKUP_HOUR (TZ), keep the KEEP newest.
# Runs in the backup container. Files are written as .tmp first, so the ops overview only sees finished dumps.
set -eu
dir=/backup
hour=${BACKUP_HOUR:-4}
keep=${KEEP:-3}

dump() {
  name="tree-$(date +%Y%m%d-%H%M).dump"
  # Explicit returns: `set -e` does not apply inside a function called from `||`.
  pg_dump -Fc -f "$dir/.$name.tmp" || return 1
  mv "$dir/.$name.tmp" "$dir/$name" || return 1
  echo "backup: $name ($(du -h "$dir/$name" | cut -f1))"
  ls -1 "$dir"/tree-*.dump | sort -r | tail -n +$((keep + 1)) | xargs -r rm -f
}

while :; do
  if [ "$(date +%H)" -ge "$hour" ] && ! ls "$dir"/tree-"$(date +%Y%m%d)"-*.dump >/dev/null 2>&1; then
    dump || { rm -f "$dir"/.tree-*.tmp; echo 'backup failed' >&2; }
  fi
  sleep 600
done
