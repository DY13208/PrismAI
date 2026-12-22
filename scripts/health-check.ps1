$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)

function Probe($Name, $Url) {
  try {
    $response = Invoke-WebRequest -UseBasicParsing -Uri $Url -TimeoutSec 10
    Write-Host "$Name $($response.StatusCode) $($response.Content)"
  } catch {
    Write-Host "$Name FAIL $($_.Exception.Message)"
    $script:failed = $true
  }
}

$failed = $false
docker compose ps
Probe 'studio' 'http://127.0.0.1:13000/main/api/healthz'
Probe 'core' 'http://127.0.0.1:13001/main/api/healthz'
Probe 'gitea' 'http://127.0.0.1:13002/api/healthz'
# Any well-formed link serves the page, which then says whether the link exists.
try { Write-Host "share $((Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:13004/s/aaaaaaaaaa' -TimeoutSec 10).StatusCode)" } catch { Write-Host "share FAIL $($_.Exception.Message)"; $failed = $true }
docker exec nocobase-platform-core-1 node -e "fetch('http://minio:9000/minio/health/live').then(r=>{console.log('minio '+r.status); process.exit(+!r.ok)}).catch(()=>process.exit(1))"
if ($LASTEXITCODE -ne 0) { Write-Host 'minio FAIL'; $failed = $true }
if ($failed) { exit 1 }

docker compose exec -T grist node -e "fetch('http://127.0.0.1:8484/status').then(r=>{console.log('grist '+r.status);process.exit(+!r.ok)})"
if ($LASTEXITCODE) { exit 1 }
