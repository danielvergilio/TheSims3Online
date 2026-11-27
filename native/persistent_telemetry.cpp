#define StartTelemetry StartTelemetryLegacy
#include "game_telemetry.cpp"
#undef StartTelemetry

// Bounded experiment: one worker at a time, for 12 seconds, with reconnect.
static volatile LONG active = 0;
extern "C" __declspec(dllexport) DWORD WINAPI StartTelemetry(LPVOID) {
    if (InterlockedCompareExchange(&active, 1, 0) != 0) return 20;
    DWORD result = 0;
    wchar_t path[MAX_PATH] = {};
    DWORD base = reinterpret_cast<DWORD>(GetModuleHandleW(nullptr));
    unsigned long long tick = 0;
    if (!GetModuleFileNameW(nullptr, path, MAX_PATH) ||
        _wcsicmp(path, L"C:\\Program Files (x86)\\Steam\\steamapps\\common\\The Sims 3\\Game\\Bin\\TS3W.exe") != 0 ||
        !base || !ReadTick(base, &tick)) { InterlockedExchange(&active, 0); return 10; }
    WSADATA data;
    if (WSAStartup(MAKEWORD(2, 2), &data)) { InterlockedExchange(&active, 0); return 12; }
    ULONGLONG deadline = GetTickCount64() + 12000;
    unsigned connections = 0, delivered = 0;
    while (GetTickCount64() < deadline) {
        SOCKET s = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
        if (s == INVALID_SOCKET) { result = 13; break; }
        DWORD timeout = 1500;
        setsockopt(s, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&timeout), sizeof(timeout));
        setsockopt(s, SOL_SOCKET, SO_SNDTIMEO, reinterpret_cast<const char*>(&timeout), sizeof(timeout));
        sockaddr_in address = {}; address.sin_family = AF_INET; address.sin_port = htons(47635); address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
        if (connect(s, reinterpret_cast<sockaddr*>(&address), sizeof(address)) == 0) {
            char line[256] = {}, response[256] = {}, expected[80] = {};
            sprintf_s(line, "{\"version\":1,\"type\":\"hello\",\"source\":\"native-persistent\",\"pid\":%lu}\n", GetCurrentProcessId());
            if (SendAll(s, line) && ReceiveLine(s, response, sizeof(response)) && strcmp(response, "{\"version\":1,\"type\":\"welcome\"}\n") == 0) {
                ++connections;
                for (unsigned sequence = 1; GetTickCount64() < deadline; ++sequence) {
                    if (!ReadTick(base, &tick)) { result = 15; break; }
                    sprintf_s(line, "{\"version\":1,\"type\":\"tick\",\"sequence\":%u,\"value\":\"%llu\"}\n", sequence, tick);
                    sprintf_s(expected, "{\"version\":1,\"type\":\"ack\",\"sequence\":%u}\n", sequence);
                    if (!SendAll(s, line) || !ReceiveLine(s, response, sizeof(response)) || strcmp(response, expected)) break;
                    ++delivered;
                    Sleep(1000);
                }
            }
        }
        closesocket(s);
        if (result != 0) break;
        if (GetTickCount64() < deadline) Sleep(500);
    }
    WSACleanup();
    if (!result && (connections == 0 || delivered == 0)) result = 16;
    InterlockedExchange(&active, 0);
    return result;
}
