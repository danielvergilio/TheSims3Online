#pragma once
#include <Windows.h>

namespace ChatOverlay {
void Initialize(HWND gameWindow);
void Shutdown();
void Render();
void Toggle();
bool IsVisible();
bool WantsMouseInput();
bool WantsKeyboardInput();
}
