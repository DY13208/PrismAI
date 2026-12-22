# 更新：先备份，再拉取代码、重新构建并启动。
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Set-Location (Split-Path $PSScriptRoot -Parent)
& "$PSScriptRoot\backup.ps1"
git pull --ff-only
if ($LASTEXITCODE) { Write-Host '拉取代码失败，服务没有改动。' -ForegroundColor Red; exit 1 }
& "$PSScriptRoot\start.ps1" -Build
exit $LASTEXITCODE
