#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <cstdint>
#include <cstdio>
#include <cstdarg>
#include <cstring>

typedef uint32_t (__cdecl *CreateLoadSaveFileInfo)(uint32_t, const wchar_t*);
typedef BOOL (__cdecl *LoadGame)(uint32_t);
typedef BOOL (__cdecl *InitializeLoadState)();
typedef BOOL (__stdcall *PeekMessageAFunction)(LPMSG, HWND, UINT, UINT, UINT);
typedef BOOL (__stdcall *PeekMessageWFunction)(LPMSG, HWND, UINT, UINT, UINT);

static BYTE* g_trampoline = nullptr;
static volatile LONG g_ready = 0;
static volatile LONG g_done = 0;
static volatile LONG g_attempted = 0;
static volatile LONG g_calls = 0;
static volatile LONG g_inHook = 0;
static DWORD g_startedAt = 0;
static PeekMessageAFunction g_originalPeekA = nullptr;
static PeekMessageWFunction g_originalPeekW = nullptr;
static uintptr_t g_createTarget = 0;
static BYTE g_createOriginal[8] = {};
static volatile LONG g_createRestored = 0;
static uintptr_t g_loadTarget = 0;
static BYTE g_loadOriginal[6] = {};
static volatile LONG g_loadRestored = 0;

static void Log(const char* format, ...) {
    char path[MAX_PATH] = {};
    DWORD length = GetTempPathA(MAX_PATH, path);
    if (!length || length + 24 >= MAX_PATH) return;
    lstrcatA(path, "TS3AutoLoadHook.log");
    FILE* file = nullptr;
    if (fopen_s(&file, path, "a") || !file) return;
    va_list args; va_start(args, format); vfprintf(file, format, args); va_end(args);
    fputc('\n', file); fclose(file);
}

static bool ReadSaveId(wchar_t* output, DWORD capacity) {
    DWORD length = GetEnvironmentVariableW(L"TS3_AUTOLOAD_SAVE", output, capacity);
    if (length == 0 || length >= capacity) {
        wchar_t profile[260] = {};
        if (GetEnvironmentVariableW(L"USERPROFILE", profile, 260)) {
            lstrcpynW(output, profile, capacity);
            lstrcatW(output, L"\\Documents\\Electronic Arts\\The Sims 3\\Saves\\Sunset Valley.sims3");
        } else {
            lstrcpynW(output, L"Sunset Valley.sims3", capacity);
        }
        return false;
    }
    return true;
}

static void SelectSaveId(wchar_t* output, DWORD capacity) {
    wchar_t configured[260] = {};
    // Keep the native probe on the logical identifier.  Filesystem paths and
    // display-name guesses create handles but do not identify a saved world.
    ReadSaveId(configured, 260);
    if (!configured[0]) ReadSaveId(configured, 260);
    lstrcpynW(output, configured, capacity);
}

static void TryLoadOnSimulatorThread() {
    if (InterlockedCompareExchange(&g_done, 0, 0)) return;
    wchar_t traceOnly[8] = {};
    if (GetEnvironmentVariableW(L"TS3_TRACE_ONLY", traceOnly, 8)) return;
    if (g_startedAt && GetTickCount() - g_startedAt < 5000) return;
    if (InterlockedCompareExchange(&g_inHook, 1, 0)) return;
    LONG call = InterlockedIncrement(&g_calls);
    if (InterlockedCompareExchange(&g_attempted, 1, 0)) { InterlockedExchange(&g_inHook, 0); return; }
    uintptr_t base = reinterpret_cast<uintptr_t>(GetModuleHandleW(nullptr));
    InitializeLoadState initializeLoadState = reinterpret_cast<InitializeLoadState>(base + 0x87e270);
    CreateLoadSaveFileInfo createInfo = reinterpret_cast<CreateLoadSaveFileInfo>(base + 0x342a50);
    LoadGame loadGame = reinterpret_cast<LoadGame>(base + 0x343680);
    wchar_t saveId[260] = {};
    SelectSaveId(saveId, 260);
    BOOL initialized = initializeLoadState();
    uint32_t handle = initialized ? createInfo(0, saveId) : 0;
    Log("sim-thread call=%ld init=%d id=%ls handle=0x%08lx", call, initialized ? 1 : 0, saveId, static_cast<unsigned long>(handle));
    if (handle) {
        BOOL loaded = loadGame(handle);
        Log("sim-thread load result=%d", loaded ? 1 : 0);
        if (loaded) InterlockedExchange(&g_done, 1);
    }
    InterlockedExchange(&g_inHook, 0);
}

extern "C" __declspec(naked) void PeekMessageAHook() {
    __asm {
        pushad
        call TryLoadOnSimulatorThread
        popad
        jmp dword ptr [g_originalPeekA]
    }
}

extern "C" __declspec(naked) void PeekMessageWHook() {
    __asm {
        pushad
        call TryLoadOnSimulatorThread
        popad
        jmp dword ptr [g_originalPeekW]
    }
}

static void RestoreCreateHook() {
    if (InterlockedCompareExchange(&g_createRestored, 1, 0)) return;
    DWORD protection = 0;
    if (VirtualProtect(reinterpret_cast<void*>(g_createTarget), sizeof(g_createOriginal), PAGE_EXECUTE_READWRITE, &protection)) {
        memcpy(reinterpret_cast<void*>(g_createTarget), g_createOriginal, sizeof(g_createOriginal));
        DWORD ignored = 0;
        VirtualProtect(reinterpret_cast<void*>(g_createTarget), sizeof(g_createOriginal), protection, &ignored);
        FlushInstructionCache(GetCurrentProcess(), reinterpret_cast<void*>(g_createTarget), sizeof(g_createOriginal));
    }
}

static void LogCreateArgument(const wchar_t* value) {
    if (!value) { Log("legit CreateLoadSaveFileInfo arg=null"); return; }
    __try { Log("legit CreateLoadSaveFileInfo arg=%ls", value); }
    __except (EXCEPTION_EXECUTE_HANDLER) { Log("legit CreateLoadSaveFileInfo arg=invalid"); }
}

static void RestoreLoadHook() {
    if (InterlockedCompareExchange(&g_loadRestored, 1, 0)) return;
    DWORD protection = 0;
    if (VirtualProtect(reinterpret_cast<void*>(g_loadTarget), sizeof(g_loadOriginal), PAGE_EXECUTE_READWRITE, &protection)) {
        memcpy(reinterpret_cast<void*>(g_loadTarget), g_loadOriginal, sizeof(g_loadOriginal));
        DWORD ignored = 0;
        VirtualProtect(reinterpret_cast<void*>(g_loadTarget), sizeof(g_loadOriginal), protection, &ignored);
        FlushInstructionCache(GetCurrentProcess(), reinterpret_cast<void*>(g_loadTarget), sizeof(g_loadOriginal));
    }
}

static void LogLoadHandle(uint32_t handle) { Log("legit LoadGame handle=0x%08lx", static_cast<unsigned long>(handle)); }

extern "C" __declspec(naked) void CreateLoadSaveFileInfoHook() {
    __asm {
        pushad
        mov eax, [esp + 36]
        push eax
        call LogCreateArgument
        add esp, 4
        call RestoreCreateHook
        popad
        jmp dword ptr [g_createTarget]
    }
}

extern "C" __declspec(naked) void LoadGameHook() {
    __asm {
        pushad
        mov eax, [esp + 36]
        push eax
        call LogLoadHandle
        add esp, 4
        call RestoreLoadHook
        popad
        jmp dword ptr [g_loadTarget]
    }
}

static bool InstallIatHook(const char* functionName, void* replacement, void** original) {
    BYTE* base = reinterpret_cast<BYTE*>(GetModuleHandleW(nullptr));
    auto* dos = reinterpret_cast<IMAGE_DOS_HEADER*>(base);
    auto* nt = reinterpret_cast<IMAGE_NT_HEADERS32*>(base + dos->e_lfanew);
    const auto& directory = nt->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_IMPORT];
    if (!directory.VirtualAddress) return false;
    auto* imports = reinterpret_cast<IMAGE_IMPORT_DESCRIPTOR*>(base + directory.VirtualAddress);
    for (; imports->Name; ++imports) {
        const char* dllName = reinterpret_cast<const char*>(base + imports->Name);
        if (_stricmp(dllName, "USER32.dll") != 0) continue;
        auto* names = reinterpret_cast<IMAGE_THUNK_DATA32*>(base + imports->OriginalFirstThunk);
        auto* addresses = reinterpret_cast<IMAGE_THUNK_DATA32*>(base + imports->FirstThunk);
        for (; names->u1.AddressOfData; ++names, ++addresses) {
            if (names->u1.Ordinal & IMAGE_ORDINAL_FLAG32) continue;
            auto* import = reinterpret_cast<IMAGE_IMPORT_BY_NAME*>(base + names->u1.AddressOfData);
            if (strcmp(reinterpret_cast<const char*>(import->Name), functionName) != 0) continue;
            *original = reinterpret_cast<void*>(addresses->u1.Function);
            DWORD protection = 0;
            if (!VirtualProtect(&addresses->u1.Function, sizeof(DWORD), PAGE_READWRITE, &protection)) return false;
            addresses->u1.Function = reinterpret_cast<DWORD>(replacement);
            DWORD ignored = 0;
            VirtualProtect(&addresses->u1.Function, sizeof(DWORD), protection, &ignored);
            FlushInstructionCache(GetCurrentProcess(), &addresses->u1.Function, sizeof(DWORD));
            Log("IAT hook installed %s original=0x%p replacement=0x%p", functionName, *original, replacement);
            return true;
        }
    }
    return false;
}

static bool InstallCreateTrace() {
    g_createTarget = reinterpret_cast<uintptr_t>(GetModuleHandleW(nullptr)) + 0x342a50;
    memcpy(g_createOriginal, reinterpret_cast<const void*>(g_createTarget), sizeof(g_createOriginal));
    DWORD protection = 0;
    if (!VirtualProtect(reinterpret_cast<void*>(g_createTarget), sizeof(g_createOriginal), PAGE_EXECUTE_READWRITE, &protection)) return false;
    reinterpret_cast<BYTE*>(g_createTarget)[0] = 0xE9;
    *reinterpret_cast<int32_t*>(g_createTarget + 1) = static_cast<int32_t>(reinterpret_cast<uintptr_t>(&CreateLoadSaveFileInfoHook) - (g_createTarget + 5));
    for (SIZE_T i = 5; i < sizeof(g_createOriginal); ++i) reinterpret_cast<BYTE*>(g_createTarget)[i] = 0x90;
    DWORD ignored = 0;
    VirtualProtect(reinterpret_cast<void*>(g_createTarget), sizeof(g_createOriginal), protection, &ignored);
    FlushInstructionCache(GetCurrentProcess(), reinterpret_cast<void*>(g_createTarget), sizeof(g_createOriginal));
    Log("CreateLoadSaveFileInfo trace installed target=0x%p", reinterpret_cast<void*>(g_createTarget));
    return true;
}

static bool InstallLoadTrace() {
    g_loadTarget = reinterpret_cast<uintptr_t>(GetModuleHandleW(nullptr)) + 0x343680;
    memcpy(g_loadOriginal, reinterpret_cast<const void*>(g_loadTarget), sizeof(g_loadOriginal));
    DWORD protection = 0;
    if (!VirtualProtect(reinterpret_cast<void*>(g_loadTarget), sizeof(g_loadOriginal), PAGE_EXECUTE_READWRITE, &protection)) return false;
    reinterpret_cast<BYTE*>(g_loadTarget)[0] = 0xE9;
    *reinterpret_cast<int32_t*>(g_loadTarget + 1) = static_cast<int32_t>(reinterpret_cast<uintptr_t>(&LoadGameHook) - (g_loadTarget + 5));
    reinterpret_cast<BYTE*>(g_loadTarget)[5] = 0x90;
    DWORD ignored = 0;
    VirtualProtect(reinterpret_cast<void*>(g_loadTarget), sizeof(g_loadOriginal), protection, &ignored);
    FlushInstructionCache(GetCurrentProcess(), reinterpret_cast<void*>(g_loadTarget), sizeof(g_loadOriginal));
    Log("LoadGame trace installed target=0x%p", reinterpret_cast<void*>(g_loadTarget));
    return true;
}

static bool InstallHook() {
    bool hookedA = InstallIatHook("PeekMessageA", reinterpret_cast<void*>(&PeekMessageAHook), reinterpret_cast<void**>(&g_originalPeekA));
    bool hookedW = InstallIatHook("PeekMessageW", reinterpret_cast<void*>(&PeekMessageWHook), reinterpret_cast<void**>(&g_originalPeekW));
    if (!hookedA && !hookedW) return false;
    if (!InstallCreateTrace()) return false;
    if (!InstallLoadTrace()) return false;
    Log("message hooks ready A=%d W=%d", hookedA ? 1 : 0, hookedW ? 1 : 0);
    return true;
}

extern "C" __declspec(dllexport) DWORD WINAPI StartTelemetry(LPVOID) {
    g_startedAt = GetTickCount();
    Sleep(1000);
    if (!InstallHook()) { Log("hook install failed"); return 10; }
    InterlockedExchange(&g_ready, 1);
    return 0;
}

BOOL WINAPI DllMain(HINSTANCE module, DWORD reason, LPVOID) {
    if (reason == DLL_PROCESS_ATTACH) DisableThreadLibraryCalls(module);
    return TRUE;
}
