#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <tlhelp32.h>
#include <cstdio>
#include <cstdlib>
#include <cstring>

static bool Read32(HANDLE process, DWORD address, DWORD* value) {
    SIZE_T bytes = 0;
    return ReadProcessMemory(process, reinterpret_cast<LPCVOID>(address), value, sizeof(*value), &bytes) && bytes == sizeof(*value);
}

int main(int argc, char** argv) {
    setvbuf(stdout, nullptr, _IONBF, 0);
    if (argc != 2) { std::puts("Uso: inspect_simulator.exe PID"); return 2; }
    DWORD pid = strtoul(argv[1], nullptr, 10);
    HANDLE snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPMODULE | TH32CS_SNAPMODULE32, pid);
    MODULEENTRY32W module = {};
    module.dwSize = sizeof(module);
    if (snapshot == INVALID_HANDLE_VALUE || !Module32FirstW(snapshot, &module)) { std::printf("Modulo indisponivel: %lu\n", GetLastError()); if (snapshot != INVALID_HANDLE_VALUE) CloseHandle(snapshot); return 1; }
    CloseHandle(snapshot);
    if (_wcsicmp(module.szModule, L"TS3W.exe") != 0) { std::puts("Processo nao corresponde a TS3W.exe"); return 1; }
    HANDLE process = OpenProcess(PROCESS_VM_READ | PROCESS_QUERY_INFORMATION, FALSE, pid);
    if (!process) { std::printf("OpenProcess falhou: %lu\n", GetLastError()); return 1; }
    wchar_t image[MAX_PATH] = {};
    DWORD imageLength = MAX_PATH;
    const wchar_t* expected = L"C:\\Program Files (x86)\\Steam\\steamapps\\common\\The Sims 3\\Game\\Bin\\TS3W.exe";
    if (!QueryFullProcessImageNameW(process, 0, image, &imageLength) || _wcsicmp(image, expected) != 0) {
        std::puts("Caminho do processo nao corresponde ao executavel analisado.");
        CloseHandle(process);
        return 1;
    }
    DWORD base = reinterpret_cast<DWORD>(module.modBaseAddr);
    DWORD root = 0, table = 0, slot = 0;
    int samples = 0;
    bool ok = Read32(process, base + 0xdd4bbc, &root);
    std::printf("pid=%lu base=0x%08lX root_read=%d root=0x%08lX\n", pid, base, ok ? 1 : 0, root);
    if (ok && root && Read32(process, root, &table) && table && Read32(process, table + 0x17c, &slot)) {
        std::printf("vtable=0x%08lX vtable_slot_17c=0x%08lX\n", table, slot);
        unsigned char bytes[32] = {};
        SIZE_T count = 0;
        if (ReadProcessMemory(process, reinterpret_cast<LPCVOID>(slot), bytes, sizeof(bytes), &count)) {
            std::printf("slot_code=");
            for (SIZE_T i = 0; i < count; ++i) std::printf("%02X", bytes[i]);
            std::printf("\n");
            // Only interpret this exact four-byte observed getter, not arbitrary code.
            if (count >= 4 && bytes[0] == 0x8d && bytes[1] == 0x41 && bytes[2] == 0xf8 && bytes[3] == 0xc3 && root >= 8) {
                DWORD candidate = root - 8, table2 = 0, slot2 = 0;
                if (Read32(process, candidate, &table2) && table2 && Read32(process, table2 + 0x2c, &slot2)) {
                    std::printf("objeto_derivado=0x%08lX vtable2=0x%08lX slot_2c=0x%08lX\n", candidate, table2, slot2);
                    if (ReadProcessMemory(process, reinterpret_cast<LPCVOID>(slot2), bytes, sizeof(bytes), &count)) {
                        std::printf("slot2_code=");
                        for (SIZE_T i = 0; i < count; ++i) std::printf("%02X", bytes[i]);
                        std::printf("\n");
                        const unsigned char getter[] = {0x8b,0x81,0x20,0x0c,0x00,0x00,0x8b,0x91,0x24,0x0c,0x00,0x00,0xc3};
                        if (count >= sizeof(getter) && memcmp(bytes, getter, sizeof(getter)) == 0) {
                            for (int i = 0; i < 5; ++i) {
                                DWORD current = 0;
                                unsigned long long value = 0;
                                SIZE_T got = 0;
                                if (!Read32(process, base + 0xdd4bbc, &current) || current != root ||
                                    !ReadProcessMemory(process, reinterpret_cast<LPCVOID>(candidate + 0xc20), &value, sizeof(value), &got) || got != sizeof(value)) {
                                    std::puts("Amostragem encerrada: objeto mudou ou leitura falhou.");
                                    break;
                                }
                                std::printf("amostra=%d candidato_tick=%llu\n", i + 1, value);
                                ++samples;
                                if (i < 4) Sleep(1000);
                            }
                        }
                    }
                }
            }
        }
    } else std::puts("Objeto ainda indisponivel ou ponteiro nao legivel.");
    CloseHandle(process);
    return ok && samples == 5 ? 0 : 1;
}
