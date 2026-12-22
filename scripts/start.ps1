# 一键启动。首次运行会生成 .env、创建数据库和账号并构建 Core；之后只启动，不改动数据。
# -Build：重新构建 Core，更新代码后使用。
param([switch]$Build)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root

function Test-Docker { cmd /c "docker info >nul 2>&1"; return $LASTEXITCODE -eq 0 }
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Write-Host '没有找到 Docker。请先安装 Docker Desktop：https://www.docker.com/products/docker-desktop/' -ForegroundColor Red
  exit 1
}
if (-not (Test-Docker)) {
  $desktop = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
  if (Test-Path $desktop) { Write-Host '正在启动 Docker Desktop…'; Start-Process $desktop }
  for ($i = 0; $i -lt 60 -and -not (Test-Docker); $i++) { Start-Sleep 3 }
  if (-not (Test-Docker)) { Write-Host 'Docker 没有运行。请打开 Docker Desktop，等它就绪后重试。' -ForegroundColor Red; exit 1 }
}

function Get-Setting($Name, $Default) {
  if (Test-Path .env) {
    $line = Get-Content .env -Encoding UTF8 | Where-Object { $_ -match "^$Name=(.+)$" } | Select-Object -Last 1
    if ($line) { return ($line -split '=', 2)[1].Trim() }
  }
  return $Default
}

$volume = if ($env:PGDATA_VOLUME) { $env:PGDATA_VOLUME } else { Get-Setting 'PGDATA_VOLUME' 'nocobase-platform_pgdata' }
cmd /c "docker volume inspect $volume >nul 2>&1"
$state = if ($LASTEXITCODE -eq 0) { 'existing' } else { 'new' }
docker run --rm -v "${root}:/project" node@sha256:a5f4366e834695d5f363b920c104953a535d3a9864d1bdf74566a0ebe01daee5 node /project/deploy/setup-env.mjs /project $state
if ($LASTEXITCODE) { exit 1 }
foreach ($name in $volume, 'nocobase-platform_runner') {
  docker volume create $name | Out-Null
  if ($LASTEXITCODE) { exit 1 }
}

if ($state -eq 'new') { Write-Host '首次启动需要下载镜像并构建，通常要十几分钟到半小时，请不要关闭窗口。' }
if ($Build) { docker compose build core; if ($LASTEXITCODE) { Write-Host '构建失败，正在运行的服务没有改动。' -ForegroundColor Red; exit 1 } }
docker compose up -d
if ($LASTEXITCODE) { Write-Host '启动失败。请查看上面的错误，或运行 docker compose logs。' -ForegroundColor Red; exit 1 }

Write-Host '等待服务就绪…'
$ready = $false
for ($i = 0; $i -lt 100; $i++) {
  $states = @(docker compose ps core studio login gitea gateway --format '{{.Health}}')
  if ($states.Count -eq 5 -and @($states | Where-Object { $_ -ne 'healthy' }).Count -eq 0) { $ready = $true; break }
  Start-Sleep 3
}
if (-not $ready) { docker compose ps; Write-Host '部分服务还没有就绪。请稍后查看 docker compose ps，或运行 docker compose logs core。' -ForegroundColor Yellow; exit 1 }

$address = Get-Setting 'PUBLIC_HOST' '127.0.0.1'
Write-Host ''
Write-Host "启动完成：http://${address}:13000" -ForegroundColor Green
Write-Host '账号 admin@core.local，初始密码是 .env 中的 CORE_PASSWORD。'
