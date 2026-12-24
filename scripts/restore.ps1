$ErrorActionPreference = 'Stop'
if (-not $args[0]) { throw 'Usage: restore.ps1 <backup-directory>' }
$root = Split-Path $PSScriptRoot -Parent
$src = Resolve-Path $args[0]
Set-Location $root

docker compose stop studio core gateway gitea login
docker cp (Join-Path $src 'studio.dump') nocobase-platform-postgres-1:/tmp/studio.dump
docker cp (Join-Path $src 'core.dump') nocobase-platform-postgres-1:/tmp/core.dump
docker exec nocobase-platform-postgres-1 pg_restore -U nocobase -d studio --clean --if-exists /tmp/studio.dump
docker exec nocobase-platform-postgres-1 pg_restore -U nocobase -d core --clean --if-exists /tmp/core.dump
docker run --rm -v nocobase-platform_studio:/data -v ${src}:/backup alpine sh -c 'rm -rf /data/* /data/.[!.]*; tar xzf /backup/studio-storage.tgz -C /data'
if (Test-Path (Join-Path $src 'portal-identities.tgz')) { docker run --rm -v nocobase-platform_portal-identities:/data -v ${src}:/backup alpine sh -c 'tar xzf /backup/portal-identities.tgz -C /data' }
docker run --rm -v nocobase-platform_core:/data -v ${src}:/backup alpine sh -c 'rm -rf /data/* /data/.[!.]*; tar xzf /backup/core-storage.tgz -C /data'
docker run --rm -v nocobase-platform_git:/data -v ${src}:/backup alpine sh -c 'rm -rf /data/* /data/.[!.]*; tar xzf /backup/gitea.tgz -C /data'
if (Test-Path (Join-Path $src 'minio.tgz')) {
  docker compose stop minio
  docker run --rm -v nocobase-platform_minio:/data -v ${src}:/backup alpine sh -c 'rm -rf /data/* /data/.[!.]*; tar xzf /backup/minio.tgz -C /data'
}
if (Test-Path (Join-Path $src 'grist.tgz')) {
  $volume = "nocobase-platform_grist_" + [guid]::NewGuid().ToString('N')
  docker volume create $volume
  if ($LASTEXITCODE) { throw 'Grist volume creation failed' }
  docker run --rm -v "${volume}:/restore" -v "${src}:/backup:ro" alpine tar xzf /backup/grist.tgz -C /restore
  if ($LASTEXITCODE) { throw 'Grist restore failed' }
  $lines = Get-Content .env | Where-Object { $_ -notmatch '^GRIST_VOLUME=' }
  @($lines; "GRIST_VOLUME=$volume") | Set-Content .env -Encoding utf8
}
docker compose up -d
Write-Host "Restored from $src"
