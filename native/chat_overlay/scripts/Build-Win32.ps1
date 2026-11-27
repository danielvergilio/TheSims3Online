$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Build = Join-Path $Root "build-win32"

if (Test-Path $Build) { Remove-Item $Build -Recurse -Force }

cmake -S $Root -B $Build -A Win32
cmake --build $Build --config Release --parallel

$Asi = Join-Path $Build "Release\TS3ChatOverlay.asi"
if (!(Test-Path $Asi)) { throw "Compilação terminou, mas o .asi não foi encontrado: $Asi" }

$Dist = Join-Path $Root "dist"
New-Item -ItemType Directory -Force -Path $Dist | Out-Null
Copy-Item $Asi (Join-Path $Dist "TS3ChatOverlay.asi") -Force
Write-Host "`nPronto: $Dist\TS3ChatOverlay.asi" -ForegroundColor Green
