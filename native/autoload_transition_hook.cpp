#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <cstdint>
#include <cstdio>
#include <cstdarg>
#include <cstring>

// TS3W 1.67 SHA256 10b2423e2368e161774462b0ef1960231ad0af298d564a7bb6a6e78c5e880609.
// Native ScriptCore.GameUtils::GameUtils_TransitionToLoadWorldImpl is VA EC1180.
// Its implementation calls EC7540(machine, UTF16 filename). EC70A0 requests menu.
using StateRequest = void (__cdecl *)(void*);
using LoadWorldRequest = void (__cdecl *)(void*, const wchar_t*);
static StateRequest g_original = nullptr;
static LoadWorldRequest g_loadWorld = nullptr;
static volatile LONG g_redirected = 0;
static wchar_t g_save[260] = {};

static void Log(const char* format, ...) {
    char filePath[MAX_PATH] = {};
    if (!GetTempPathA(MAX_PATH, filePath)) return;
    if (strcat_s(filePath, "TS3AutoLoadHook.log")) return;
    FILE* file = nullptr;
    if (fopen_s(&file, filePath, "a") || !file) return;
    SYSTEMTIME time = {};
    GetLocalTime(&time);
    fprintf(file, "%02u:%02u:%02u.%03u pid=%lu ", time.wHour, time.wMinute, time.wSecond, time.wMilliseconds, GetCurrentProcessId());
    va_list args;
    va_start(args, format);
    vfprintf(file, format, args);
    va_end(args);
    fputc('\n', file);
    fclose(file);
}

static bool ReadSave() {
    DWORD n = GetEnvironmentVariableW(L"TS3_AUTOLOAD_SAVE", g_save, 260);
    if (n >= 260) { Log("invalid save filename length"); return false; }
    if (!n) wcscpy_s(g_save, L"Sunset Valley.sims3");
    // GameStateInWorld expects the save directory name, as captured from menu.
    // Accept an old full-path configuration by selecting its final component.
    const wchar_t* last = g_save;
    for (const wchar_t* p = g_save; *p; ++p) if (*p == L'\\' || *p == L'/') last = p + 1;
    if (last != g_save) memmove(g_save, last, (wcslen(last) + 1) * sizeof(wchar_t));
    size_t size = wcslen(g_save);
    if (size <= 6 || _wcsicmp(g_save + size - 6, L".sims3")) { Log("save must end with .sims3"); return false; }
    return true;
}

static void __cdecl RedirectMainMenu(void* machine) {
    if (!machine || InterlockedCompareExchange(&g_redirected, 1, 0)) {
        g_original(machine);
        return;
    }
    // Retain the original request's bookkeeping, then replace its pending state.
    // This matches the Frida onLeave experiment and keeps later menu returns normal.
    g_original(machine);
    Log("redirect-main-menu tid=%lu machine=%p save=%ls", GetCurrentThreadId(), machine, g_save);
    g_loadWorld(machine, g_save);
    const auto* state = reinterpret_cast<const BYTE*>(machine);
    Log("load-world-queued state=0x%08lx", *reinterpret_cast<const DWORD*>(state + 0x30));
}

extern "C" __declspec(dllexport) DWORD WINAPI StartTelemetry(LPVOID) {
    if (g_original) return 0;
    if (!ReadSave()) return 1;
    auto* base = reinterpret_cast<BYTE*>(GetModuleHandleW(nullptr));
    auto* target = base + 0xac70a0;
    const BYTE expected[] = {0x6a,0x00,0x6a,0x00,0x6a,0x00};
    if (memcmp(target, expected, sizeof(expected))) { Log("unsupported menu entry bytes"); return 2; }
    // Complete 6-byte prologue contains three position-independent push 0's.
    auto* trampoline = static_cast<BYTE*>(VirtualAlloc(nullptr, 11, MEM_COMMIT | MEM_RESERVE, PAGE_EXECUTE_READWRITE));
    if (!trampoline) return 3;
    memcpy(trampoline, target, 6);
    trampoline[6] = 0xe9;
    *reinterpret_cast<int32_t*>(trampoline + 7) = static_cast<int32_t>((target + 6) - (trampoline + 11));
    g_original = reinterpret_cast<StateRequest>(trampoline);
    g_loadWorld = reinterpret_cast<LoadWorldRequest>(base + 0xac7540);
    DWORD old = 0;
    if (!VirtualProtect(target, 6, PAGE_EXECUTE_READWRITE, &old)) { g_original = nullptr; VirtualFree(trampoline, 0, MEM_RELEASE); return 4; }
    target[0] = 0xe9;
    *reinterpret_cast<int32_t*>(target + 1) = static_cast<int32_t>(reinterpret_cast<BYTE*>(&RedirectMainMenu) - (target + 5));
    target[5] = 0x90;
    DWORD ignored = 0;
    VirtualProtect(target, 6, old, &ignored);
    FlushInstructionCache(GetCurrentProcess(), target, 6);
    Log("transition-hook-ready target=%p save=%ls", target, g_save);
    return 0;
}

BOOL WINAPI DllMain(HINSTANCE module, DWORD reason, LPVOID) {
    if (reason == DLL_PROCESS_ATTACH) DisableThreadLibraryCalls(module);
    return TRUE;
}
