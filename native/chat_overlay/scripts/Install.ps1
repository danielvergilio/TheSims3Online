param(
  [Parameter(Mandatory=$true)]
  [string]$GameBin
)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Asi = Join-Path $Root "dist\TS3ChatOverlay.asi"
if (!(Test-Path $Asi)) { throw "Build the ASI with scripts\Build-Win32.ps1 first" }
if (!(Test-Path $GameBin)) { throw "Game\Bin not found: $GameBin" }
Copy-Item $Asi (Join-Path $GameBin "TS3ChatOverlay.asi") -Force
Write-Host "Installed at: $GameBin\TS3ChatOverlay.asi" -ForegroundColor Green
Write-Host "A working ASI loader must already be present in Game\Bin." -ForegroundColor Yellow
