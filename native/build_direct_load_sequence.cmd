@echo off
setlocal
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat" x86 >nul
if errorlevel 1 exit /b 1
cl /nologo /W4 /EHsc /MT native\direct_load_sequence.cpp /Fe:artifacts\native\direct_load_sequence.exe /link user32.lib /INCREMENTAL:NO
exit /b %errorlevel%
