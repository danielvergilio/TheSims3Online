@echo off
setlocal
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat" x86 >nul
if errorlevel 1 exit /b 1
if not exist artifacts\native mkdir artifacts\native
cl /nologo /W4 /EHsc /LD /MT native\game_telemetry.cpp /Foartifacts\native\game_telemetry.obj /Fe:artifacts\native\TS3GameTelemetry.dll /link ws2_32.lib /INCREMENTAL:NO /EXPORT:StartTelemetry=_StartTelemetry@4
if errorlevel 1 exit /b 1
cl /nologo /W4 /EHsc /MT native\inject_telemetry.cpp /Foartifacts\native\inject_telemetry.obj /Fe:artifacts\native\inject_telemetry.exe /link /INCREMENTAL:NO
if errorlevel 1 exit /b 1
cl /nologo /W4 /EHsc /MT native\check_telemetry_host.cpp /Foartifacts\native\check_telemetry_host.obj /Fe:artifacts\native\check_telemetry_host.exe /link /INCREMENTAL:NO
exit /b %errorlevel%
