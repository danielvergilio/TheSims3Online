@echo off
setlocal
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat" x86 >nul
if errorlevel 1 exit /b 1
if not exist artifacts\native mkdir artifacts\native
cl /nologo /W4 /EHsc /LD /MT native\autoload_transition_hook.cpp /Foartifacts\native\autoload_hook.obj /Fe:artifacts\native\TS3AutoLoadHook.dll /link /INCREMENTAL:NO /EXPORT:StartTelemetry=_StartTelemetry@4
exit /b %errorlevel%
