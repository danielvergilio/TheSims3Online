@echo off
setlocal
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat" x86 >nul
if errorlevel 1 exit /b 1
cl /nologo /W4 /EHsc /MT native\test_base_game_filter.cpp /Foartifacts\native\test_base_game_filter.obj /Fe:artifacts\native\test_base_game_filter.exe /link advapi32.lib /INCREMENTAL:NO
exit /b %errorlevel%
