#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <tlhelp32.h>
#include <cstdio>
#include <cstdlib>
#include <cwchar>

static DWORD RemoteModule(DWORD pid, const wchar_t* name) {
    HANDLE snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPMODULE | TH32CS_SNAPMODULE32, pid);
    if (snapshot == INVALID_HANDLE_VALUE) return 0;
    MODULEENTRY32W entry = {}; entry.dwSize = sizeof(entry); DWORD result = 0;
    if (Module32FirstW(snapshot, &entry)) do { if (_wcsicmp(entry.szModule, name) == 0) { result = reinterpret_cast<DWORD>(entry.modBaseAddr); break; } } while (Module32NextW(snapshot, &entry));
    CloseHandle(snapshot); return result;
}
static bool RunThread(HANDLE process, DWORD address, LPVOID arg, DWORD* result) {
    HANDLE thread = CreateRemoteThread(process, nullptr, 0, reinterpret_cast<LPTHREAD_START_ROUTINE>(address), arg, 0, nullptr);
    if (!thread) { std::printf("CreateRemoteThread falhou: %lu\n", GetLastError()); return false; }
    DWORD wait = WaitForSingleObject(thread, 20000);
    bool ok = wait == WAIT_OBJECT_0 && GetExitCodeThread(thread, result);
    if (!ok) std::printf("Thread nao concluiu: wait=%lu erro=%lu\n", wait, GetLastError());
    CloseHandle(thread); return ok;
}
int wmain(int argc, wchar_t** argv) {
    if (argc != 3) return 2;
    DWORD pid = wcstoul(argv[1], nullptr, 10);
    HANDLE process = OpenProcess(PROCESS_CREATE_THREAD | PROCESS_QUERY_INFORMATION | PROCESS_VM_OPERATION | PROCESS_VM_WRITE | PROCESS_VM_READ, FALSE, pid);
    if (!process) { std::printf("OpenProcess falhou: %lu\n", GetLastError()); return 1; }
    wchar_t image[MAX_PATH] = {}; DWORD len = MAX_PATH;
    const wchar_t* expected = L"C:\\Program Files (x86)\\Steam\\steamapps\\common\\The Sims 3\\Game\\Bin\\TS3W.exe";
    if (!QueryFullProcessImageNameW(process, 0, image, &len) || _wcsicmp(image, expected)) { std::puts("Processo incorreto"); CloseHandle(process); return 1; }
    HMODULE local = LoadLibraryExW(argv[2], nullptr, DONT_RESOLVE_DLL_REFERENCES);
    FARPROC localStart = local ? GetProcAddress(local, "StartTelemetry") : nullptr;
    FARPROC loader = GetProcAddress(GetModuleHandleW(L"kernel32.dll"), "LoadLibraryW");
    HMODULE loaderOwner = nullptr; wchar_t ownerPath[MAX_PATH] = {};
    if (!localStart || !loader || !GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT, reinterpret_cast<LPCWSTR>(loader), &loaderOwner) || !GetModuleFileNameW(loaderOwner, ownerPath, MAX_PATH)) {
        std::puts("Nao foi possivel resolver funcoes"); if (local) FreeLibrary(local); CloseHandle(process); return 1;
    }
    const wchar_t* ownerName = wcsrchr(ownerPath, L'\\'); ownerName = ownerName ? ownerName + 1 : ownerPath;
    DWORD remoteOwner = RemoteModule(pid, ownerName);
    if (!remoteOwner) { std::puts("Modulo do carregador nao encontrado"); FreeLibrary(local); CloseHandle(process); return 1; }
    DWORD remoteLoader = remoteOwner + (reinterpret_cast<DWORD>(loader) - reinterpret_cast<DWORD>(loaderOwner));
    DWORD startRva = reinterpret_cast<DWORD>(localStart) - reinterpret_cast<DWORD>(local);
    SIZE_T bytes = (wcslen(argv[2]) + 1) * sizeof(wchar_t), written = 0;
    LPVOID remotePath = VirtualAllocEx(process, nullptr, bytes, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE);
    if (!remotePath || !WriteProcessMemory(process, remotePath, argv[2], bytes, &written) || written != bytes) {
        std::printf("Preparacao falhou: %lu\n", GetLastError()); if (remotePath) VirtualFreeEx(process, remotePath, 0, MEM_RELEASE); FreeLibrary(local); CloseHandle(process); return 1;
    }
    DWORD remoteLibrary = 0, result = 0;
    bool loaded = RunThread(process, remoteLoader, remotePath, &remoteLibrary);
    // If the loader timed out, its argument may still be in use.
    if (loaded) VirtualFreeEx(process, remotePath, 0, MEM_RELEASE);
    bool ok = loaded && remoteLibrary && RunThread(process, remoteLibrary + startRva, nullptr, &result) && result == 0;
    std::printf("TELEMETRIA_NATIVA pid=%lu modulo=0x%08lX retorno=%lu resultado=%s\n", pid, remoteLibrary, result, ok ? "OK" : "FALHOU");
    FreeLibrary(local); CloseHandle(process); return ok ? 0 : 1;
}
