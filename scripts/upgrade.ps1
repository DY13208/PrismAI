$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
& "$PSScriptRoot\backup.ps1"
docker compose pull
docker compose build core
docker compose up -d
docker compose ps
