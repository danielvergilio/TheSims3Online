#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <tlhelp32.h>
#include <cstdio>

static DWORD FindGamePid() {
    HANDLE snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    if (snapshot == INVALID_HANDLE_VALUE) return 0;
    PROCESSENTRY32W entry = {}; entry.dwSize = sizeof(entry);
    DWORD pid = 0;
    if (Process32FirstW(snapshot, &entry)) do {
        if (_wcsicmp(entry.szExeFile, L"TS3W.exe") == 0) { pid = entry.th32ProcessID; break; }
    } while (Process32NextW(snapshot, &entry));
    CloseHandle(snapshot);
    return pid;
}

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

int wmain() {
    DWORD pid = FindGamePid();
    g_pid = pid;
    HWND window = nullptr;
    EnumWindows(FindWindowForPid, reinterpret_cast<LPARAM>(&window));
    if (!window) { std::puts("JANELA_NAO_ENCONTRADA"); return 1; }
    SetForegroundWindow(window);
    INPUT inputs[2] = {};
    inputs[0].type = INPUT_KEYBOARD;
    inputs[0].ki.wVk = VK_RETURN;
    inputs[1] = inputs[0];
    inputs[1].ki.dwFlags = KEYEVENTF_KEYUP;
    UINT sent = SendInput(2, inputs, sizeof(INPUT));
    std::printf("ENTER_ENVIADO=%u\n", sent);
    return sent == 2 ? 0 : 1;
}
