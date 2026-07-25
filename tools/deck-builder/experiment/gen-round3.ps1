# Generates ROUND 3: the CALIBRATED winners on 20 fresh balanced-genre movies,
# with the genre-hint A/B (half show "Name this <genre>", half don't).
#   S21 tight-calibrated, S22 paraphrase-calibrated -> 10 each = 20 puzzles.
#   Writes to rounds\round3\ (rounds 1 and 2 untouched).
#
#   .\gen-round3.ps1            -> 10 per strategy (20 puzzles)
#   .\gen-round3.ps1 -Force     -> re-research (ignore cache)
param(
  [int]$Per = 10,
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
if (-not (Test-Path ".env") -and (Test-Path "..\.env")) { Copy-Item "..\.env" ".env" }
if (-not (Test-Path "node_modules")) {
  Write-Host "Installing dependencies..." -ForegroundColor Yellow
  npm install
}

$env:DECK_TIER = $Tier
$total = 2 * $Per
Write-Host "Round 3: $total puzzles ($Per each of S21,S22) + genre-hint A/B | tier $Tier" -ForegroundColor Cyan

$a = @(
  "tsx", "src/gen-experiment.ts",
  "--input", "rounds\round3\films.json",
  "--output", "rounds\round3\puzzles.json",
  "--strategies", "S21,S22",
  "--per", "$Per",
  "--ab-genre-hint"
)
if ($Force) { $a += "--force" }
& npx @a
