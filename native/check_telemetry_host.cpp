#include <windows.h>
#include <cstdio>
int wmain(int argc, wchar_t** argv) {
    if (argc != 2) return 2;
    HMODULE module = LoadLibraryW(argv[1]);
    if (!module) return 3;
    auto start = reinterpret_cast<DWORD (WINAPI*)(LPVOID)>(GetProcAddress(module, "StartTelemetry"));
    DWORD status = start ? start(nullptr) : 999;
    std::printf("Host de teste: retorno=%lu (esperado 10)\n", status);
    FreeLibrary(module);
    return status == 10 ? 0 : 1;
}
