#define WIN32_LEAN_AND_MEAN
#include <winsock2.h>
#include <windows.h>
#include <cstdint>
#include <cstdio>
#include <cstring>

struct Event {
    uint32_t type;
    uint64_t sim_id;
    uint64_t actor_id;
    uint64_t target_id;
};
static SRWLOCK lock = SRWLOCK_INIT;
static Event events[256];
static unsigned head = 0, count = 0;
static unsigned long dropped = 0;
static volatile LONG workerActive = 0;

// Locate the private unmanaged allocation owned by the script. The signature is
// checked in committed, writable private regions; inaccessible pages are skipped.
static volatile unsigned char* FindEventBuffer() {
    SYSTEM_INFO info; GetSystemInfo(&info);
    uintptr_t address = reinterpret_cast<uintptr_t>(info.lpMinimumApplicationAddress);
    const uintptr_t end = reinterpret_cast<uintptr_t>(info.lpMaximumApplicationAddress);
    MEMORY_BASIC_INFORMATION page = {};
    while (address < end && VirtualQuery(reinterpret_cast<void*>(address), &page, sizeof(page)) == sizeof(page)) {
        uintptr_t next = reinterpret_cast<uintptr_t>(page.BaseAddress) + page.RegionSize;
        if (next <= address) break;
        if (page.State == MEM_COMMIT && page.Type == MEM_PRIVATE && page.RegionSize >= 8 * 1024 * 1024 &&
            (page.Protect == PAGE_READWRITE || page.Protect == PAGE_EXECUTE_READWRITE)) {
            __try {
                volatile unsigned char* p = reinterpret_cast<volatile unsigned char*>(page.BaseAddress);
                for (size_t i = 0; i + 48 <= page.RegionSize; i += 4) {
                    if (p[i] == 'T' && p[i+1] == 'S' && p[i+2] == '3' && p[i+3] == 'N' &&
                        p[i+4] == 'E' && p[i+5] == 'T' && p[i+6] == 'E' && p[i+7] == 'V' &&
                        p[i+8] == 'E' && p[i+9] == 'N' && p[i+10] == 'T' && p[i+11] == 'V' &&
                        p[i+12] == '0' && p[i+13] == '0' && p[i+14] == '1' && p[i+15] == '!') return p + i;
                }
            } __except (EXCEPTION_EXECUTE_HANDLER) { }
        }
        address = next;
    }
    return nullptr;
}

static bool TakeSharedEvent(volatile unsigned char* p, Event* result) {
    if (!p || p[16] != 2) return false;
    MemoryBarrier();
    result->type = *reinterpret_cast<volatile uint32_t*>(p + 20);
    result->sim_id = *reinterpret_cast<volatile uint64_t*>(p + 24);
    result->actor_id = *reinterpret_cast<volatile uint64_t*>(p + 32);
    result->target_id = *reinterpret_cast<volatile uint64_t*>(p + 40);
    return true;
}

extern "C" __declspec(dllexport) int __cdecl TS3BridgePing() {
    char path[MAX_PATH] = {};
    DWORD n = GetTempPathA(MAX_PATH, path);
    if (!n || n + 24 >= MAX_PATH) return 0;
    strcat_s(path, "TS3ModBridge-start.log");
    FILE* f = nullptr;
    if (fopen_s(&f, path, "a") || !f) return 0;
    fprintf(f, "bootstrap pid=%lu\n", GetCurrentProcessId());
    fclose(f);
    return 1;
}

extern "C" __declspec(dllexport) int __cdecl TS3PublishEvent(uint32_t type, uint64_t simId, uint64_t actorId, uint64_t targetId) {
    AcquireSRWLockExclusive(&lock);
    if (count == 256) { ++dropped; ReleaseSRWLockExclusive(&lock); return 0; }
    Event& item = events[(head + count) % 256];
    item.type = type; item.sim_id = simId; item.actor_id = actorId; item.target_id = targetId;
    ++count;
    ReleaseSRWLockExclusive(&lock);
    return 1;
}

extern "C" __declspec(dllexport) int __cdecl TS3ReadEvent(uint32_t* type, uint64_t* simId, uint64_t* actorId, uint64_t* targetId) {
    if (!type || !simId || !actorId || !targetId) return -1;
    AcquireSRWLockExclusive(&lock);
    if (InterlockedCompareExchange(&workerActive, 0, 0)) { ReleaseSRWLockExclusive(&lock); return -2; }
    if (!count) { ReleaseSRWLockExclusive(&lock); return 0; }
    Event item = events[head]; head = (head + 1) % 256; --count;
    ReleaseSRWLockExclusive(&lock);
    *type = item.type; *simId = item.sim_id; *actorId = item.actor_id; *targetId = item.target_id;
    return 1;
}
extern "C" __declspec(dllexport) unsigned long __cdecl TS3DroppedEvents() {
    AcquireSRWLockShared(&lock); unsigned long value = dropped; ReleaseSRWLockShared(&lock); return value;
}

static bool SendAll(SOCKET s, const char* text) {
    int size = static_cast<int>(strlen(text)), done = 0;
    while (done < size) { int n = send(s, text + done, size - done, 0); if (n <= 0) return false; done += n; }
    return true;
}
static bool ReadLine(SOCKET s, char* output, size_t capacity) {
    size_t used = 0;
    while (used + 1 < capacity) {
        if (recv(s, output + used, 1, 0) != 1) return false;
        if (output[used++] == '\n') { output[used] = 0; return true; }
    }
    return false;
}
// Explicit bounded worker; keep item until its acknowledgment. One consumer only.
extern "C" __declspec(dllexport) DWORD WINAPI TS3TransmitEvents(LPVOID) {
    if (InterlockedCompareExchange(&workerActive, 1, 0)) return 20;
    WSADATA data;
    if (WSAStartup(MAKEWORD(2, 2), &data)) { InterlockedExchange(&workerActive, 0); return 12; }
    SOCKET socketHandle = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (socketHandle == INVALID_SOCKET) { WSACleanup(); InterlockedExchange(&workerActive, 0); return 13; }
    DWORD timeout = 2000;
    setsockopt(socketHandle, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&timeout), sizeof(timeout));
    sockaddr_in address = {}; address.sin_family = AF_INET; address.sin_port = htons(47636); address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    DWORD result = 14;
    char message[320], response[128], expected[80];
    if (connect(socketHandle, reinterpret_cast<sockaddr*>(&address), sizeof(address)) == 0 &&
        SendAll(socketHandle, "{\"version\":1,\"type\":\"hello\",\"source\":\"mod-bridge\"}\n") &&
        ReadLine(socketHandle, response, sizeof(response)) && strcmp(response, "{\"version\":1,\"type\":\"welcome\"}\n") == 0) {
        result = 0;
        ULONGLONG deadline = GetTickCount64() + 15000;
        volatile unsigned char* shared = FindEventBuffer();
        if (!shared) result = 17;
        for (unsigned sequence = 1; GetTickCount64() < deadline;) {
            if (!shared) break;
            Event item = {}; bool available = TakeSharedEvent(shared, &item);
            if (!available) { Sleep(50); continue; }
            sprintf_s(message, "{\"version\":1,\"type\":\"event\",\"sequence\":%u,\"eventType\":%u,\"sim\":\"%llu\",\"actor\":\"%llu\",\"target\":\"%llu\"}\n", sequence, item.type, item.sim_id, item.actor_id, item.target_id);
            sprintf_s(expected, "{\"version\":1,\"type\":\"ack\",\"sequence\":%u}\n", sequence);
            if (!SendAll(socketHandle, message) || !ReadLine(socketHandle, response, sizeof(response)) || strcmp(response, expected)) { result = 16; break; }
            MemoryBarrier(); shared[16] = 0;
            ++sequence;
        }
    }
    closesocket(socketHandle); WSACleanup(); InterlockedExchange(&workerActive, 0); return result;
}
