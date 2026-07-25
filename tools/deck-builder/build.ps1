# Runs the deck-builder over films.json -> out\movies.json.
# Defaults to a 5-film SMOKE TEST so a full run is never accidental.
#
#   .\build.ps1                  -> 5-film smoke test (flex tier)
#   .\build.ps1 -Full            -> all 100 films
#   .\build.ps1 -Limit 10        -> first 10 films
#   .\build.ps1 -Full -Force     -> rebuild everything, ignore prior results
#   .\build.ps1 -Tier standard   -> opt out of flex (full price, steadier latency)
param(
  [int]$Limit = 5,
  [switch]$Full,
  [switch]$Force,
  [ValidateSet("flex", "standard", "priority")]
  [string]$Tier = "flex"
)

Set-Location $PSScriptRoot

$hasEnv = $env:GEMINI_API_KEY -or $env:GOOGLE_API_KEY
$hasDotenv = (Test-Path ".env") -and (Select-String -Path ".env" -Pattern '^\s*GEMINI_API_KEY=\S' -Quiet)
if (-not ($hasEnv -or $hasDotenv)) {
  Write-Error "No API key found. Run  .\set-key.ps1  first."
  exit 1
}

if (-not (Test-Path "node_modules")) {
  Write-Host "Installing dependencies..." -ForegroundColor Yellow
  npm install
}

$env:DECK_TIER = $Tier
$scope = if ($Full) { "all 100" } else { "$Limit" }
Write-Host "Building $scope film(s) | tier: $Tier | output: out\movies.json" -ForegroundColor Cyan

$cliArgs = @("tsx", "src/deck-builder.ts", "--input", "films.json", "--output", "out/movies.json")
if (-not $Full) { $cliArgs += @("--limit", "$Limit") }
if ($Force) { $cliArgs += "--force" }

& npx @cliArgs
