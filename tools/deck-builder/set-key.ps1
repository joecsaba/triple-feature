# Sets your Gemini API key for the deck-builder.
#
#   .\set-key.ps1                  -> prompts (hidden input), sets it for THIS window
#   .\set-key.ps1 -Key "AIza..."   -> set inline
#   .\set-key.ps1 -Persist         -> also save to .env so future windows pick it up
#
# Get a key at https://aistudio.google.com/apikey
param(
  [string]$Key,
  [switch]$Persist
)

if (-not $Key) {
  $secure = Read-Host "Paste your GEMINI_API_KEY" -AsSecureString
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  $Key = [Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
}

$Key = "$Key".Trim()
if (-not $Key) {
  Write-Error "No key provided."
  exit 1
}

# Set for the current PowerShell session (process env; lasts until this window closes).
$env:GEMINI_API_KEY = $Key
Write-Host "GEMINI_API_KEY set for this session." -ForegroundColor Green

if ($Persist) {
  $envPath = Join-Path $PSScriptRoot ".env"
  $keep = @()
  if (Test-Path $envPath) {
    $keep = @(Get-Content $envPath | Where-Object { $_ -notmatch '^\s*GEMINI_API_KEY=' })
  }
  $out = @("GEMINI_API_KEY=$Key") + $keep
  # WriteAllLines writes UTF-8 without BOM; a BOM would corrupt the first .env line.
  [System.IO.File]::WriteAllLines($envPath, $out)
  Write-Host "Saved to .env (future windows will use it automatically)." -ForegroundColor Green
}

Write-Host ""
Write-Host "Next:" -ForegroundColor Cyan
Write-Host "  .\build.ps1          smoke test, 5 films" -ForegroundColor Cyan
Write-Host "  .\build.ps1 -Full    all 100 films" -ForegroundColor Cyan
