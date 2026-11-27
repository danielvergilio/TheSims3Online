#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <cstdio>
#include <cstdlib>
int wmain(int argc, wchar_t** argv) {
    if (argc != 2) return 2;
    const unsigned long pid = wcstoul(argv[1], nullptr, 10);
    wchar_t name[128] = {}; swprintf_s(name, L"Local\\TS3ChatBubble-%lu", pid);
    HANDLE map = OpenFileMappingW(FILE_MAP_READ, FALSE, name);
    if (!map) { std::printf("mapping unavailable error=%lu\n", GetLastError()); return 3; }
    const unsigned char* p = static_cast<const unsigned char*>(MapViewOfFile(map, FILE_MAP_READ, 0, 0, 64));
    if (!p) { CloseHandle(map); return 4; }
    std::printf("request=%ld sim=%llu projected=%ld visible=%ld x=%f y=%f\n",
        *reinterpret_cast<const LONG*>(p + 4), *reinterpret_cast<const unsigned long long*>(p + 8),
        *reinterpret_cast<const LONG*>(p + 16), *reinterpret_cast<const LONG*>(p + 20),
        *reinterpret_cast<const float*>(p + 24), *reinterpret_cast<const float*>(p + 28));
    UnmapViewOfFile(p); CloseHandle(map); return 0;
}
