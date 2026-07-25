# Starts the blind play+rate web app, then opens it in your browser.
#   .\play.ps1            -> serve on http://localhost:5178
#   .\play.ps1 -Port 8080
param([int]$Port = 5178)
Set-Location $PSScriptRoot

if (-not (Test-Path "puzzles.json")) {
  Write-Error "No puzzles.json yet. Run  .\gen-experiment.ps1  first."
  exit 1
}
if (-not (Test-Path "node_modules")) {
  Write-Host "Installing dependencies..." -ForegroundColor Yellow
  npm install
}

$env:PORT = "$Port"
Write-Host "Opening http://localhost:$Port ... (Ctrl+C here to stop)" -ForegroundColor Cyan
Start-Process "http://localhost:$Port"
& npx tsx src/server.ts
