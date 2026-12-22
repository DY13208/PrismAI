$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
if (-not (Test-Path .env)) { throw '.env is missing. Restore it from backup before starting.' }
docker compose up -d --build
& "$PSScriptRoot\health-check.ps1"
