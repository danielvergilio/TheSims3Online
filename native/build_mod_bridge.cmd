@echo off
setlocal
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat" x86 >nul
if errorlevel 1 exit /b 1
if not exist artifacts\native mkdir artifacts\native
cl /nologo /W4 /EHsc /LD /MT native\mod_bridge.cpp /Foartifacts\native\mod_bridge.obj /Fe:artifacts\native\TS3ModBridge.dll /link ws2_32.lib /INCREMENTAL:NO /EXPORT:TS3TransmitEvents=_TS3TransmitEvents@4 /EXPORT:StartTelemetry=_TS3TransmitEvents@4
exit /b %errorlevel%
