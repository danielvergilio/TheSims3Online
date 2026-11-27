@echo off
setlocal
call "C:\Program Files (x86)\Microsoft Visual Studio\2022\BuildTools\VC\Auxiliary\Build\vcvarsall.bat" x86 >nul
if errorlevel 1 exit /b 1
if not exist artifacts\native\chatbuild mkdir artifacts\native\chatbuild
cl /nologo /LD /MT /EHsc /std:c++17 /DWIN32_LEAN_AND_MEAN /DNOMINMAX /D_CRT_SECURE_NO_WARNINGS ^
 /I native\chat_overlay\src /I artifacts\chat-deps\imgui /I artifacts\chat-deps\imgui\backends /I artifacts\chat-deps\minhook\include ^
 /Foartifacts\native\chatbuild\ ^
 native\chat_overlay\src\dllmain.cpp native\chat_overlay\src\d3d9_hook.cpp native\chat_overlay\src\chat_overlay.cpp native\chat_overlay\src\chat_network.cpp native\chat_overlay\src\logger.cpp ^
 artifacts\chat-deps\imgui\imgui.cpp artifacts\chat-deps\imgui\imgui_draw.cpp artifacts\chat-deps\imgui\imgui_tables.cpp artifacts\chat-deps\imgui\imgui_widgets.cpp ^
 artifacts\chat-deps\imgui\backends\imgui_impl_win32.cpp artifacts\chat-deps\imgui\backends\imgui_impl_dx9.cpp ^
 artifacts\chat-deps\minhook\src\buffer.c artifacts\chat-deps\minhook\src\hook.c artifacts\chat-deps\minhook\src\trampoline.c artifacts\chat-deps\minhook\src\hde\hde32.c ^
 /Fe:artifacts\native\TS3ChatOverlay-real.asi /link d3d9.lib user32.lib gdi32.lib ws2_32.lib /INCREMENTAL:NO
exit /b %errorlevel%
