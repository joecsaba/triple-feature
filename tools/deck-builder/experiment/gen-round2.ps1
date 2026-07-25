# Generates ROUND 2: the round-1 winning strategies on 40 fresh movies.
#   objects/props (S05), three-unrelated (S03), tight-connection (S01), paraphrased-lines (S07)
#   -> 10 movies each = 40 puzzles. Writes to rounds\round2\ (round 1 untouched).
#
#   .\gen-round2.ps1            -> 10 per strategy (40 puzzles)
#   .\gen-round2.ps1 -Per 5     -> 5 per strategy (20 puzzles, cheaper)
#   .\gen-round2.ps1 -Force     -> re-research (ignore cache)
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
$total = 4 * $Per
Write-Host "Round 2: $total puzzles ($Per each of S05,S03,S01,S07) | tier $Tier" -ForegroundColor Cyan

$a = @(
  "tsx", "src/gen-experiment.ts",
  "--input", "rounds\round2\films.json",
  "--output", "rounds\round2\puzzles.json",
  "--strategies", "S05,S03,S01,S07",
  "--per", "$Per"
)
if ($Force) { $a += "--force" }
& npx @a
