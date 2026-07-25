# Plays ROUND 2 (rounds\round2\). Ratings save to rounds\round2\ratings.json.
#   .\play-round2.ps1            -> http://localhost:5179
param([int]$Port = 5179)
Set-Location $PSScriptRoot

if (-not (Test-Path "rounds\round2\puzzles.json")) {
  Write-Error "No round-2 puzzles yet. Run  .\gen-round2.ps1  first."
  exit 1
}
if (-not (Test-Path "node_modules")) { npm install }

$env:PORT = "$Port"
$env:CLUELAB_ROOT = (Resolve-Path "rounds\round2").Path
Write-Host "Round 2 - opening http://localhost:$Port  (Ctrl+C to stop)" -ForegroundColor Cyan
Start-Process "http://localhost:$Port"
& npx tsx src/server.ts
