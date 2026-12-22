$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$dest = Join-Path $root "backups\$stamp"
New-Item -ItemType Directory -Force -Path $dest | Out-Null

docker exec nocobase-platform-postgres-1 pg_dump -U nocobase -d studio -Fc -f /tmp/studio.dump
docker exec nocobase-platform-postgres-1 pg_dump -U nocobase -d core -Fc -f /tmp/core.dump
docker cp nocobase-platform-postgres-1:/tmp/studio.dump (Join-Path $dest 'studio.dump')
docker cp nocobase-platform-postgres-1:/tmp/core.dump (Join-Path $dest 'core.dump')
docker run --rm -v nocobase-platform_studio:/data -v ${dest}:/backup alpine tar czf /backup/studio-storage.tgz -C /data .
docker run --rm -v nocobase-platform_core:/data -v ${dest}:/backup alpine tar czf /backup/core-storage.tgz -C /data .
docker run --rm -v nocobase-platform_git:/data -v ${dest}:/backup alpine tar czf /backup/gitea.tgz -C /data .
docker run --rm -v nocobase-platform_minio:/data -v ${dest}:/backup alpine tar czf /backup/minio.tgz -C /data .
Copy-Item (Join-Path $root 'config\studio.yml') (Join-Path $dest 'studio.yml')
Copy-Item (Join-Path $root 'config\core.yml') (Join-Path $dest 'core.yml')
Copy-Item (Join-Path $root '.env') (Join-Path $dest 'env.txt')
Copy-Item gateway/portal -Destination (Join-Path $dest 'portal') -Recurse
Copy-Item gateway/Caddyfile -Destination (Join-Path $dest 'gateway.Caddyfile')
Copy-Item config/grist/Caddyfile -Destination (Join-Path $dest 'grist.Caddyfile')
$running = docker compose ps --status running -q grist
if ($running) { docker compose stop grist; if ($LASTEXITCODE) { throw 'Grist stop failed' } }
try {
  docker compose run --rm --no-deps -T --user 0 -v "${dest}:/backup" --entrypoint tar grist czf /backup/grist.tgz -C /persist .
  if ($LASTEXITCODE) { throw 'Grist backup failed' }
} finally {
  if ($running) { docker compose start grist }
}
Write-Host "Backup written to $dest"
