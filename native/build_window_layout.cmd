@echo off
setlocal
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat" x86 >nul
if errorlevel 1 exit /b 1
if not exist artifacts\native mkdir artifacts\native
cl /nologo /W4 /EHsc /MT native\window_layout.cpp /Foartifacts\native\window_layout.obj /Fe:artifacts\native\TS3WindowLayout.exe /link user32.lib /INCREMENTAL:NO
exit /b %errorlevel%
