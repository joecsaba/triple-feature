# Generates the blind experiment deck (20 secret strategies x N movies each).
#
#   .\gen-experiment.ps1            -> default: 4 movies per strategy (80 puzzles)
#   .\gen-experiment.ps1 -Per 2     -> 2 per strategy (40 puzzles, cheaper)
#   .\gen-experiment.ps1 -Force     -> re-research from scratch (ignore cache)
#
# Needs a Gemini key: run ..\set-key.ps1 -Persist once first.
param(
  [int]$Per = 4,
  [switch]$Force,
  [ValidateSet("flex", "standard", "priority")]
  [string]$Tier = "flex"
)
Set-Location $PSScriptRoot

$keyHere = $env:GEMINI_API_KEY -or $env:GOOGLE_API_KEY
$keyDotenv = (Test-Path "..\.env") -and (Select-String -Path "..\.env" -Pattern '^\s*GEMINI_API_KEY=\S' -Quiet)
if (-not ($keyHere -or $keyDotenv)) {
  Write-Error "No API key. Run  ..\set-key.ps1 -Persist  first."
  exit 1
}
# dotenv in this project loads ./.env; mirror the parent key in if needed.
if (-not (Test-Path ".env") -and (Test-Path "..\.env")) { Copy-Item "..\.env" ".env" }

if (-not (Test-Path "node_modules")) {
  Write-Host "Installing dependencies..." -ForegroundColor Yellow
  npm install
}

$env:DECK_TIER = $Tier
$films = "..\films.json"
$total = 20 * $Per
Write-Host "Generating ~$total puzzles ($Per per strategy) | tier $Tier" -ForegroundColor Cyan

$a = @("tsx", "src/gen-experiment.ts", "--input", $films, "--per", "$Per")
if ($Force) { $a += "--force" }
& npx @a
