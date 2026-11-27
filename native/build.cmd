@echo off
setlocal
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat" x86 >nul
if errorlevel 1 exit /b 1
if not exist artifacts\native mkdir artifacts\native
cl /nologo /W4 /EHsc /LD /MT native\network_probe.cpp /Foartifacts\native\network_probe.obj /Fe:artifacts\native\TS3NetworkProbe.asi /link ws2_32.lib /INCREMENTAL:NO
if errorlevel 1 exit /b 1
cl /nologo /W4 /EHsc /MT native\test_host.cpp /Foartifacts\native\test_host.obj /Fe:artifacts\native\test_host.exe /link /INCREMENTAL:NO
if errorlevel 1 exit /b 1
cl /nologo /W4 /EHsc /MT native\inspect_simulator.cpp /Foartifacts\native\inspect_simulator.obj /Fe:artifacts\native\inspect_simulator.exe /link /INCREMENTAL:NO
exit /b %errorlevel%
