// Production log drains and a preserved baseline; never launches TS3.
#include "ring_bridge.cpp"
#include "../artifacts/native/managed-log-baseline.h"
#include <algorithm>
#include <cstdlib>

static unsigned checks = 0, opens = 0;
static void RequireLog(bool value, const char* message) { ++checks; if (!value) {fprintf(stderr, "FAIL: %s\n", message); std::exit(1);} }
static HANDLE CountOpen(const wchar_t* filename) { ++opens; return CreateFileW(filename, FILE_APPEND_DATA, FILE_SHARE_READ | FILE_SHARE_WRITE, nullptr, OPEN_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr); }
static void Fill(ManagedLogRing* logs, uint32_t count, uint32_t start = 0) {
    memset(logs, 0, sizeof(*logs)); logs->read = start; logs->write = start + count;
    for (uint32_t index = 0; index < count; ++index) swprintf_s(logs->entries[(start + index) % 64], L"entry-%03lu a\u00e7\u00e3o", index);
}
static std::string Messages(const wchar_t* filename) {
    TS3Network::FileHandle file(CreateFileW(filename, GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE, nullptr, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr));
    RequireLog(file.value != INVALID_HANDLE_VALUE, "log must be readable after drain");
    std::string result; char bytes[4096]; DWORD count = 0;
    while (ReadFile(file.value, bytes, sizeof(bytes), &count, nullptr) && count) result.append(bytes, count);
    std::string messages; size_t start = 0;
    while (start < result.size()) {size_t end = result.find('\n', start); if (end == std::string::npos) end = result.size();
        size_t entry = result.find("entry-", start); if (entry < end) messages.append(result, entry, end - entry).append("\n"); start = end + 1;}
    return messages;
}
using Drain = void (*)(volatile unsigned char*);
static double Measure(Drain drain, volatile unsigned char* ring, ManagedLogRing* logs, const wchar_t* filename, unsigned& calls) {
    LARGE_INTEGER frequency, before, after; QueryPerformanceFrequency(&frequency);
    double samples[3];
    for (int sample = 0; sample < 3; ++sample) {
        DeleteFileW(filename); opens = 0; QueryPerformanceCounter(&before);
        for (int repeat = 0; repeat < 30; ++repeat) {Fill(logs, 64); drain(ring);}
        QueryPerformanceCounter(&after); samples[sample] = 1000.0 * (after.QuadPart - before.QuadPart) / frequency.QuadPart;
        calls = opens;
    }
    std::sort(samples, samples + 3); return samples[1];
}
int main() {
    wchar_t temporary[MAX_PATH] = {}, filename[MAX_PATH] = {}; GetTempPathW(MAX_PATH, temporary);
    swprintf_s(filename, L"%sts3-log-perf-%lu-%llu.log", temporary, GetCurrentProcessId(), GetTickCount64());
    wcscpy_s(managedLogPath, filename); appendOpenHook = CountOpen;
    std::vector<unsigned char> memory(RequiredRingBytes, 0); auto ring = memory.data(); auto logs = reinterpret_cast<ManagedLogRing*>(ring + ManagedLogOffset);
    Fill(logs, 64); opens = 0; DrainManagedLogBaseline(ring);
    RequireLog(opens == 64 && logs->read == logs->write, "baseline opens one file per entry"); const std::string baseline = Messages(filename); DeleteFileW(filename);
    Fill(logs, 64); opens = 0; DrainManagedLog(ring);
    RequireLog(opens == 1 && logs->read == logs->write, "production uses one file handle for a full drain");
    RequireLog(Messages(filename) == baseline && baseline.find("a\xc3\xa7\xc3\xa3o") != std::string::npos, "ordered UTF8 content remains identical"); DeleteFileW(filename);
    Fill(logs, 3); logs->entries[1][0] = 0xd800; logs->entries[1][1] = 0; DrainManagedLog(ring);
    RequireLog(logs->read == 1, "bad UTF16 preserves the successful prefix and leaves the failed entry pending");
    wcscpy_s(logs->entries[1], L"entry-001 a\u00e7\u00e3o"); DrainManagedLog(ring);
    RequireLog(logs->read == 3, "retry resumes after the successful prefix");
    const std::string retried = Messages(filename);
    RequireLog(retried.find("entry-000") == retried.rfind("entry-000"), "successful prefix is never replayed"); DeleteFileW(filename);
    Fill(logs, 64, 0xfffffff0); opens = 0; DrainManagedLog(ring);
    RequireLog(opens == 1 && logs->read == logs->write, "ring wrap retains bounded acknowledgements"); DeleteFileW(filename);
    Fill(logs, 0); opens = 0; DrainManagedLog(ring); RequireLog(opens == 0, "empty ring never opens the log");
    wchar_t missing[MAX_PATH] = {}; swprintf_s(missing, L"%sts3-missing-%lu\\log", temporary, GetCurrentProcessId()); wcscpy_s(managedLogPath, missing);
    Fill(logs, 2); DrainManagedLog(ring); RequireLog(logs->read == 0, "failed open acknowledges no entries"); wcscpy_s(managedLogPath, filename);
    unsigned oldCalls = 0, newCalls = 0;
    const double oldMs = Measure(DrainManagedLogBaseline, ring, logs, filename, oldCalls), newMs = Measure(DrainManagedLog, ring, logs, filename, newCalls);
    RequireLog(oldCalls == 1920 && newCalls == 30, "benchmark file opens reduced64fold");
    DeleteFileW(filename); appendOpenHook = nullptr;
    printf("Native managed-log performance: %u checks passed; same per-entry ACK/UTF8/retry with one handle per drain.\n", checks);
    printf("{\"checks\":%u,\"messagesPerSample\":1920,\"baselineOpens\":%u,\"optimizedOpens\":%u,\"baselineMedianMs\":%.3f,\"optimizedMedianMs\":%.3f}\n", checks, oldCalls, newCalls, oldMs, newMs);
    return 0;
}
