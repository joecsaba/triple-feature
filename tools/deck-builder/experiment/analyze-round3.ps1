# Prints the ROUND 3 leaderboard (rounds\round3\ratings.json) + genre & hint A/B.
Set-Location $PSScriptRoot
$env:CLUELAB_ROOT = (Resolve-Path "rounds\round3").Path
& npx tsx src/analyze.ts
