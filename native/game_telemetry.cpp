#define WIN32_LEAN_AND_MEAN
#include <winsock2.h>
#include <windows.h>
#include <cstdio>
#include <cstring>

static bool ReadAt(DWORD address, void* out, SIZE_T size) {
    SIZE_T got = 0;
    return ReadProcessMemory(GetCurrentProcess(), reinterpret_cast<LPCVOID>(address), out, size, &got) && got == size;
}
static bool SendAll(SOCKET s, const char* text) {
    int length = static_cast<int>(strlen(text)), sent = 0;
    while (sent < length) { int n = send(s, text + sent, length - sent, 0); if (n <= 0) return false; sent += n; }
    return true;
}
static bool ReceiveLine(SOCKET s, char* buffer, size_t capacity) {
    size_t used = 0;
    while (used + 1 < capacity) {
        int n = recv(s, buffer + used, 1, 0);
        if (n != 1) return false;
        if (buffer[used++] == '\n') { buffer[used] = 0; return true; }
    }
    return false;
}
static bool ReadTick(DWORD base, unsigned long long* value) {
    DWORD root = 0, table = 0, slot = 0, table2 = 0, slot2 = 0;
    const unsigned char getter1[] = {0x8d,0x41,0xf8,0xc3};
    const unsigned char getter2[] = {0x8b,0x81,0x20,0x0c,0x00,0x00,0x8b,0x91,0x24,0x0c,0x00,0x00,0xc3};
    unsigned char bytes1[sizeof(getter1)], bytes2[sizeof(getter2)];
    if (!ReadAt(base + 0xdd4bbc, &root, 4) || root < 8 || !ReadAt(root, &table, 4) ||
        !ReadAt(table + 0x17c, &slot, 4) || !ReadAt(slot, bytes1, sizeof(bytes1)) || memcmp(bytes1, getter1, sizeof(bytes1)) ||
        !ReadAt(root - 8, &table2, 4) || !ReadAt(table2 + 0x2c, &slot2, 4) ||
        !ReadAt(slot2, bytes2, sizeof(bytes2)) || memcmp(bytes2, getter2, sizeof(bytes2)) ||
        !ReadAt(root - 8 + 0xc20, value, sizeof(*value))) return false;
    DWORD again = 0;
    return ReadAt(base + 0xdd4bbc, &again, 4) && again == root;
}

extern "C" __declspec(dllexport) DWORD WINAPI StartTelemetry(LPVOID) {
    wchar_t path[MAX_PATH] = {};
    if (!GetModuleFileNameW(nullptr, path, MAX_PATH) ||
        _wcsicmp(path, L"C:\\Program Files (x86)\\Steam\\steamapps\\common\\The Sims 3\\Game\\Bin\\TS3W.exe") != 0) return 10;
    DWORD base = reinterpret_cast<DWORD>(GetModuleHandleW(nullptr));
    unsigned long long first = 0;
    if (!base || !ReadTick(base, &first)) return 11;
    WSADATA data;
    if (WSAStartup(MAKEWORD(2, 2), &data)) return 12;
    SOCKET s = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (s == INVALID_SOCKET) { WSACleanup(); return 13; }
    DWORD timeout = 5000;
    setsockopt(s, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&timeout), sizeof(timeout));
    setsockopt(s, SOL_SOCKET, SO_SNDTIMEO, reinterpret_cast<const char*>(&timeout), sizeof(timeout));
    sockaddr_in address = {}; address.sin_family = AF_INET; address.sin_port = htons(47634); address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    DWORD result = 14;
    char line[256] = {}, response[256] = {}, expected[80] = {};
    if (connect(s, reinterpret_cast<sockaddr*>(&address), sizeof(address)) == 0) {
        sprintf_s(line, "{\"version\":1,\"type\":\"hello\",\"source\":\"native-read-only\",\"pid\":%lu}\n", GetCurrentProcessId());
        if (SendAll(s, line) && ReceiveLine(s, response, sizeof(response)) && strcmp(response, "{\"version\":1,\"type\":\"welcome\"}\n") == 0) {
            result = 0;
            for (int i = 1; i <= 5; ++i) {
                unsigned long long tick = 0;
                if (!ReadTick(base, &tick)) { result = 15; break; }
                sprintf_s(line, "{\"version\":1,\"type\":\"tick\",\"sequence\":%d,\"value\":\"%llu\"}\n", i, tick);
                sprintf_s(expected, "{\"version\":1,\"type\":\"ack\",\"sequence\":%d}\n", i);
                if (!SendAll(s, line) || !ReceiveLine(s, response, sizeof(response)) || strcmp(response, expected)) { result = 16; break; }
                if (i < 5) Sleep(1000);
            }
        }
    }
    closesocket(s); WSACleanup(); return result;
}

BOOL WINAPI DllMain(HINSTANCE module, DWORD reason, LPVOID) {
    if (reason == DLL_PROCESS_ATTACH) DisableThreadLibraryCalls(module);
    return TRUE;
}
