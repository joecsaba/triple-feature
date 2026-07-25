# Prints the ROUND 2 leaderboard (rounds\round2\ratings.json).
Set-Location $PSScriptRoot
$env:CLUELAB_ROOT = (Resolve-Path "rounds\round2").Path
& npx tsx src/analyze.ts
