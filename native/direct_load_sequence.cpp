#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <tlhelp32.h>
#include <cstdio>
#include <cstdlib>

static DWORD g_pid = 0;

static BOOL CALLBACK FindWindowForPid(HWND candidate, LPARAM parameter) {
    DWORD pid = 0;
    GetWindowThreadProcessId(candidate, &pid);
    if (pid == g_pid && IsWindowVisible(candidate) && GetWindow(candidate, GW_OWNER) == nullptr) {
        *reinterpret_cast<HWND*>(parameter) = candidate;
        return FALSE;
    }
    return TRUE;
}

static HWND WaitForWindow(DWORD pid) {
    g_pid = pid;
    for (int attempt = 0; attempt < 120; ++attempt) {
        HWND window = nullptr;
        EnumWindows(FindWindowForPid, reinterpret_cast<LPARAM>(&window));
        if (window) return window;
        Sleep(500);
    }
    return nullptr;
}

static void ClickWindow(HWND window, LONG x, LONG y) {
    RECT rect = {};
    GetWindowRect(window, &rect);
    const double scaleX = static_cast<double>(rect.right - rect.left) / 1024.0;
    const double scaleY = static_cast<double>(rect.bottom - rect.top) / 720.0;
    POINT point = {
        rect.left + static_cast<LONG>(x * scaleX),
        rect.top + static_cast<LONG>(y * scaleY),
    };
    ShowWindow(window, SW_SHOW);
    SetWindowPos(window, HWND_TOP, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW);
    BringWindowToTop(window);
    SetForegroundWindow(window);
    Sleep(150);
    SetCursorPos(point.x, point.y);
    INPUT inputs[2] = {};
    inputs[0].type = INPUT_MOUSE;
    inputs[0].mi.dwFlags = MOUSEEVENTF_LEFTDOWN;
    inputs[1] = inputs[0];
    inputs[1].mi.dwFlags = MOUSEEVENTF_LEFTUP;
    SendInput(2, inputs, sizeof(INPUT));
}

int wmain(int argc, wchar_t** argv) {
    if (argc < 2) {
        std::fputs("Uso: direct_load_sequence.exe PID [delay_ms]\n", stderr);
        return 2;
    }
    const DWORD pid = wcstoul(argv[1], nullptr, 10);
    const DWORD delay = argc >= 3 ? wcstoul(argv[2], nullptr, 10) : 25000;
    HWND window = WaitForWindow(pid);
    if (!window) {
        std::fputs("JANELA_NAO_ENCONTRADA\n", stderr);
        return 1;
    }
    Sleep(delay);
    ClickWindow(window, 440, 84);
    Sleep(600);
    ClickWindow(window, 692, 518);
    Sleep(1400);
    ClickWindow(window, 324, 420);
    Sleep(900);
    ClickWindow(window, 514, 648);
    Sleep(900);
    ClickWindow(window, 440, 84);
    Sleep(500);
    ClickWindow(window, 608, 483);
    std::puts("SEQUENCIA_DE_LOAD_ENVIADA");
    return 0;
}
