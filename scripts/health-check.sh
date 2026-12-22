#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
docker compose ps
curl -fsS http://127.0.0.1:13000/main/api/healthz
echo
curl -fsS http://127.0.0.1:13001/main/api/healthz
echo
curl -fsS http://127.0.0.1:13002/api/healthz
echo
curl -fsS -o /dev/null -w 'share %{http_code}\n' http://127.0.0.1:13004/s/aaaaaaaaaa
docker exec nocobase-platform-core-1 node -e "fetch('http://minio:9000/minio/health/live').then(r=>{console.log('minio '+r.status); process.exit(+!r.ok)})"

docker compose exec -T grist node -e "fetch('http://127.0.0.1:8484/status').then(r=>{console.log('grist '+r.status);process.exit(+!r.ok)})"
