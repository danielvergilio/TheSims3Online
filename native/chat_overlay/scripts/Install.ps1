param(
  [Parameter(Mandatory=$true)]
  [string]$GameBin
)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Asi = Join-Path $Root "dist\TS3ChatOverlay.asi"
if (!(Test-Path $Asi)) { throw "Compile primeiro executando scripts\Build-Win32.ps1" }
if (!(Test-Path $GameBin)) { throw "Game\Bin não encontrado: $GameBin" }
Copy-Item $Asi (Join-Path $GameBin "TS3ChatOverlay.asi") -Force
Write-Host "Instalado em: $GameBin\TS3ChatOverlay.asi" -ForegroundColor Green
Write-Host "É necessário já ter um ASI Loader funcionando no Game\Bin." -ForegroundColor Yellow
