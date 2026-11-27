#include <windows.h>
#include <cstdio>

int main(int argc, char** argv) {
    if (argc != 2) return 2;
    HMODULE library = LoadLibraryA(argv[1]);
    if (!library) { std::printf("LoadLibrary failed: %lu\n", GetLastError()); return 1; }
    Sleep(5000);
    // The probe's worker has completed; process exit unloads the library.
    return 0;
}
