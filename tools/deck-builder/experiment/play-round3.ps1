# Plays ROUND 3 (rounds\round3\). Ratings save to rounds\round3\ratings.json.
#   .\play-round3.ps1            -> http://localhost:5180
param([int]$Port = 5180)
Set-Location $PSScriptRoot

if (-not (Test-Path "rounds\round3\puzzles.json")) {
  Write-Error "No round-3 puzzles yet. Run  .\gen-round3.ps1  first."
  exit 1
}
if (-not (Test-Path "node_modules")) { npm install }

$env:PORT = "$Port"
$env:CLUELAB_ROOT = (Resolve-Path "rounds\round3").Path
Write-Host "Round 3 - opening http://localhost:$Port  (Ctrl+C to stop)" -ForegroundColor Cyan
Start-Process "http://localhost:$Port"
& npx tsx src/server.ts
