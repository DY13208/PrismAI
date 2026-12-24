#!/bin/sh
set -eu
if [ "${1:-}" = "" ]; then
  echo "Usage: restore.sh <backup-directory>" >&2
  exit 2
fi
root="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)"
src="$1"
cd "$root"
docker compose stop studio core gateway gitea login
docker cp "$src/studio.dump" nocobase-platform-postgres-1:/tmp/studio.dump
docker cp "$src/core.dump" nocobase-platform-postgres-1:/tmp/core.dump
docker exec nocobase-platform-postgres-1 pg_restore -U nocobase -d studio --clean --if-exists /tmp/studio.dump
docker exec nocobase-platform-postgres-1 pg_restore -U nocobase -d core --clean --if-exists /tmp/core.dump
docker run --rm -v nocobase-platform_studio:/data -v "$src:/backup" alpine sh -c 'rm -rf /data/* /data/.[!.]*; tar xzf /backup/studio-storage.tgz -C /data'
if [ -f "$src/portal-identities.tgz" ]; then docker run --rm -v nocobase-platform_portal-identities:/data -v "$src:/backup" alpine sh -c 'tar xzf /backup/portal-identities.tgz -C /data'; fi
docker run --rm -v nocobase-platform_core:/data -v "$src:/backup" alpine sh -c 'rm -rf /data/* /data/.[!.]*; tar xzf /backup/core-storage.tgz -C /data'
docker run --rm -v nocobase-platform_git:/data -v "$src:/backup" alpine sh -c 'rm -rf /data/* /data/.[!.]*; tar xzf /backup/gitea.tgz -C /data'
if [ -f "$src/minio.tgz" ]; then
  docker compose stop minio
  docker run --rm -v nocobase-platform_minio:/data -v "$src:/backup" alpine sh -c 'rm -rf /data/* /data/.[!.]*; tar xzf /backup/minio.tgz -C /data'
fi
if [ -f "$src/grist.tgz" ]; then
  volume=$(docker volume create)
  docker run --rm -v "$volume:/restore" -v "$src:/backup:ro" alpine tar xzf /backup/grist.tgz -C /restore
  sed -i '/^GRIST_VOLUME=/d' .env
  printf '\nGRIST_VOLUME=%s\n' "$volume" >>.env
fi
docker compose up -d
echo "Restored from $src"
