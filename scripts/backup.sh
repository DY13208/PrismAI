#!/bin/sh
set -eu
root="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
stamp="$(date +%Y%m%d-%H%M%S)"
dest="$root/backups/$stamp"
mkdir -p "$dest"
docker exec nocobase-platform-postgres-1 pg_dump -U nocobase -d studio -Fc -f /tmp/studio.dump
docker exec nocobase-platform-postgres-1 pg_dump -U nocobase -d core -Fc -f /tmp/core.dump
docker cp nocobase-platform-postgres-1:/tmp/studio.dump "$dest/studio.dump"
docker cp nocobase-platform-postgres-1:/tmp/core.dump "$dest/core.dump"
docker run --rm -v nocobase-platform_studio:/data -v "$dest:/backup" alpine tar czf /backup/studio-storage.tgz -C /data .
docker run --rm -v nocobase-platform_portal-identities:/data -v "$dest:/backup" alpine tar czf /backup/portal-identities.tgz -C /data .
docker run --rm -v nocobase-platform_core:/data -v "$dest:/backup" alpine tar czf /backup/core-storage.tgz -C /data .
docker run --rm -v nocobase-platform_git:/data -v "$dest:/backup" alpine tar czf /backup/gitea.tgz -C /data .
docker run --rm -v nocobase-platform_minio:/data -v "$dest:/backup" alpine tar czf /backup/minio.tgz -C /data .
cp "$root/.env" "$dest/env.txt"
cd "$root"
cp -R gateway/portal "$dest/portal"
cp gateway/Caddyfile "$dest/gateway.Caddyfile"
cp config/grist/Caddyfile "$dest/grist.Caddyfile"
if [ -n "$(docker compose ps --status running -q grist)" ]; then
  docker compose stop grist
  trap 'docker compose start grist' EXIT
fi
docker compose run --rm --no-deps -T --user 0 -v "$dest:/backup" --entrypoint tar grist czf /backup/grist.tgz -C /persist .
echo "Backup written to $dest"
