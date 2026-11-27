@echo off
setlocal
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat" x86 >nul
if errorlevel 1 exit /b 1
if not exist artifacts\native mkdir artifacts\native
cl /nologo /W4 /EHsc /MT native\inspect_chat_bubble.cpp /Foartifacts\native\inspect_chat_bubble.obj /Fe:artifacts\native\inspect_chat_bubble.exe /link /INCREMENTAL:NO
exit /b %errorlevel%
