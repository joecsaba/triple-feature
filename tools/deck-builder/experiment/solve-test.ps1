# Run the blind LLM solver over a round and compare with the human outcomes.
#   .\solve-test.ps1                       # round3, casual persona
#   .\solve-test.ps1 -Persona expert
#   .\solve-test.ps1 -Round round2 -Force
param(
  [ValidateSet("casual", "expert")]
  [string]$Persona = "casual",
  [string]$Round = "round3",
  [string]$Model = "",
  [switch]$Force
)

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
Push-Location $here
try {
  if ($Round -eq "round1") { $puzzles = "puzzles.json" }
  else { $puzzles = "rounds\$Round\puzzles.json" }

  $cliArgs = @("src/solve-test.ts", "--puzzles", $puzzles, "--persona", $Persona)
  if ($Model) { $cliArgs += @("--model", $Model) }
  if ($Force) { $cliArgs += "--force" }
  npx tsx @cliArgs
} finally {
  Pop-Location
}
