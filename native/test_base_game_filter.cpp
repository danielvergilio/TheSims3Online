#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include "base_game_filter.h"

static unsigned checks = 0;
static void Check(bool value, const char* message) {
    if (!value) { std::fprintf(stderr, "FAILED: %s\n", message); std::exit(1); }
    ++checks;
}
static unsigned char* Fixture() {
    auto base = static_cast<unsigned char*>(VirtualAlloc(nullptr, 0xc00000, MEM_COMMIT | MEM_RESERVE, PAGE_READWRITE));
    Check(base != nullptr, "allocate private fixture");
    auto dos = reinterpret_cast<IMAGE_DOS_HEADER*>(base); dos->e_magic = IMAGE_DOS_SIGNATURE; dos->e_lfanew = 0x80;
    auto nt = reinterpret_cast<IMAGE_NT_HEADERS32*>(base + 0x80);
    nt->Signature = IMAGE_NT_SIGNATURE; nt->FileHeader.Machine = IMAGE_FILE_MACHINE_I386;
    nt->OptionalHeader.Magic = IMAGE_NT_OPTIONAL_HDR32_MAGIC; nt->OptionalHeader.SizeOfImage = 0xc00000;
    nt->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_IMPORT] = {0x1000, sizeof(IMAGE_IMPORT_DESCRIPTOR) * 2};
    auto imports = reinterpret_cast<IMAGE_IMPORT_DESCRIPTOR*>(base + 0x1000);
    imports[0].Name = 0x1100; imports[0].OriginalFirstThunk = 0x1200; imports[0].FirstThunk = TS3BaseGame::QuerySlotRva;
    strcpy_s(reinterpret_cast<char*>(base + 0x1100), 32, "ADVAPI32.dll");
    *reinterpret_cast<DWORD*>(base + 0x1200) = 0x1300;
    strcpy_s(reinterpret_cast<char*>(base + 0x1302), 32, "RegQueryValueExA");
    *reinterpret_cast<DWORD*>(base + TS3BaseGame::QuerySlotRva) = reinterpret_cast<DWORD>(&RegQueryValueExA);
    for (DWORD rva : TS3BaseGame::ProductReturnRvas) {
        base[rva - 6] = 0xff; base[rva - 5] = 0x15;
        *reinterpret_cast<DWORD*>(base + rva - 4) = reinterpret_cast<DWORD>(base + TS3BaseGame::QuerySlotRva);
    }
    return base;
}
static LSTATUS QueryFromInspectedCaller(unsigned char* base, DWORD after, HKEY key, DWORD* type, DWORD* value, DWORD* size) {
    // A tiny private test thunk places its return address at the same RVA as
    // the inspected CALL. This executes our wrapper and the real Win32 API,
    // not the game or any bytes copied from the game.
    unsigned char* code = base + after - 36;
    const DWORD arguments[] = {reinterpret_cast<DWORD>(size), reinterpret_cast<DWORD>(value), reinterpret_cast<DWORD>(type),
        0, reinterpret_cast<DWORD>("ProductID"), reinterpret_cast<DWORD>(key)};
    for (unsigned index = 0; index < 6; ++index) {
        code[index * 5] = 0x68; memcpy(code + index * 5 + 1, &arguments[index], 4);
    }
    code[36] = 0xc3;
    DWORD previous = 0;
    Check(VirtualProtect(code, 37, PAGE_EXECUTE_READWRITE, &previous) != FALSE, "enable private fixture thunk");
    FlushInstructionCache(GetCurrentProcess(), code, 37);
    const LSTATUS result = reinterpret_cast<LSTATUS(*)()>(code)();
    DWORD ignored = 0; Check(VirtualProtect(code, 37, previous, &ignored) != FALSE, "restore private fixture protection");
    return result;
}
int main() {
    auto base = Fixture();
    base[TS3BaseGame::DirectoryReturnRva - 6] = 0x90;
    Check(!TS3BaseGame::Install(reinterpret_cast<HMODULE>(base)), "reject mismatched call signature");
    Check(*reinterpret_cast<DWORD*>(base + TS3BaseGame::QuerySlotRva) == reinterpret_cast<DWORD>(&RegQueryValueExA), "failed install preserves import");
    base[TS3BaseGame::DirectoryReturnRva - 6] = 0xff;
    base[0x1302] = 'X';
    Check(!TS3BaseGame::Install(reinterpret_cast<HMODULE>(base)), "reject missing named import");
    base[0x1302] = 'R';
    Check(TS3BaseGame::Install(reinterpret_cast<HMODULE>(base)), "install private fixture IAT");
    Check(TS3BaseGame::originalQuery == &RegQueryValueExA, "preserve real API address");
    Check(*reinterpret_cast<DWORD*>(base + TS3BaseGame::QuerySlotRva) == reinterpret_cast<DWORD>(&TS3BaseGame::QueryHook), "only selected IAT slot replaced");
    Check(TS3BaseGame::Install(reinterpret_cast<HMODULE>(base)), "installation idempotent");

    char name[160] = {};
    sprintf_s(name, "Software\\TS3MultiplayerTests\\BaseGameFilter-%lu-%llu", GetCurrentProcessId(), GetTickCount64());
    HKEY key = nullptr;
    Check(RegCreateKeyExA(HKEY_CURRENT_USER, name, 0, nullptr, 0, KEY_ALL_ACCESS, nullptr, &key, nullptr) == ERROR_SUCCESS, "create fictitious HKCU fixture");
    DWORD saved = 19;
    Check(RegSetValueExA(key, "ProductID", 0, REG_DWORD, reinterpret_cast<const BYTE*>(&saved), sizeof(saved)) == ERROR_SUCCESS, "write fictitious product");
    const void* caller = base + TS3BaseGame::DirectoryReturnRva;
    DWORD type = 0, size = sizeof(DWORD), value = 0;
    LSTATUS result = RegQueryValueExA(key, "ProductID", nullptr, &type, reinterpret_cast<BYTE*>(&value), &size);
    Check(result == ERROR_SUCCESS && value == saved, "read real fixture value");
    Check(TS3BaseGame::FilterResult(result, caller, base, "ProductID", type, reinterpret_cast<BYTE*>(&value), &size, sizeof(value)) == ERROR_FILE_NOT_FOUND && value == 0, "hide expansion from known product caller");
    value = 0; size = sizeof(value);
    Check(RegQueryValueExA(key, "ProductID", nullptr, &type, reinterpret_cast<BYTE*>(&value), &size) == ERROR_SUCCESS && value == saved, "persisted registry value untouched");
    for (DWORD rva : TS3BaseGame::ProductReturnRvas) {
        value = 0; size = 4; type = 0;
        Check(QueryFromInspectedCaller(base, rva, key, &type, &value, &size) == ERROR_FILE_NOT_FOUND && value == 0 && type == REG_DWORD,
            "installed wrapper hides real fixture product from inspected caller");
    }
    value = 0; size = 4;
    Check(RegQueryValueExA(key, "ProductID", nullptr, &type, reinterpret_cast<BYTE*>(&value), &size) == ERROR_SUCCESS && value == saved,
        "full wrapper queries preserve stored product");
    value = 1001; size = sizeof(value);
    Check(TS3BaseGame::FilterResult(ERROR_SUCCESS, caller, base, "ProductID", REG_DWORD, reinterpret_cast<BYTE*>(&value), &size, sizeof(value)) == ERROR_SUCCESS && value == 1001, "preserve Steam base product");
    value = 1;
    Check(TS3BaseGame::FilterResult(ERROR_SUCCESS, caller, base, "productid", REG_DWORD, reinterpret_cast<BYTE*>(&value), &size, sizeof(value)) == ERROR_SUCCESS && value == 1, "preserve native base product");
    for (DWORD product = 2; product <= 21; ++product) for (DWORD rva : TS3BaseGame::ProductReturnRvas) {
        value = product; size = sizeof(value);
        Check(TS3BaseGame::FilterResult(ERROR_SUCCESS, base + rva, base, "PRODUCTID", REG_DWORD, reinterpret_cast<BYTE*>(&value), &size, sizeof(value)) == ERROR_FILE_NOT_FOUND && value == 0, "hide each expansion/stuff product at each inspected caller");
    }
    value = 19;
    Check(TS3BaseGame::FilterResult(ERROR_SUCCESS, base + 0x2000, base, "ProductID", REG_DWORD, reinterpret_cast<BYTE*>(&value), &size, 4) == ERROR_SUCCESS && value == 19, "other callers untouched");
    Check(TS3BaseGame::FilterResult(ERROR_SUCCESS, caller, base, "Other", REG_DWORD, reinterpret_cast<BYTE*>(&value), &size, 4) == ERROR_SUCCESS && value == 19, "other value names untouched");
    Check(TS3BaseGame::FilterResult(ERROR_SUCCESS, caller, base, "ProductID", REG_BINARY, reinterpret_cast<BYTE*>(&value), &size, 4) == ERROR_SUCCESS && value == 19, "other types untouched");
    Check(TS3BaseGame::FilterResult(ERROR_ACCESS_DENIED, caller, base, "ProductID", REG_DWORD, reinterpret_cast<BYTE*>(&value), &size, 4) == ERROR_ACCESS_DENIED && value == 19, "API failures untouched");
    size = 0;
    Check(RegQueryValueExA(key, "ProductID", nullptr, &type, nullptr, &size) == ERROR_SUCCESS && size == 4, "real size-only query");
    Check(TS3BaseGame::FilterResult(ERROR_SUCCESS, caller, base, "ProductID", REG_DWORD, nullptr, &size, 0) == ERROR_SUCCESS && size == 4, "size-only query untouched");
    Check(TS3BaseGame::FilterResult(ERROR_SUCCESS, caller, base, "ProductID", REG_DWORD, reinterpret_cast<BYTE*>(&value), &size, 3) == ERROR_SUCCESS && value == 19, "small input capacity untouched");
    size = 3;
    Check(TS3BaseGame::FilterResult(ERROR_SUCCESS, caller, base, "ProductID", REG_DWORD, reinterpret_cast<BYTE*>(&value), &size, 4) == ERROR_SUCCESS && value == 19, "wrong output size untouched");
    auto hooked = reinterpret_cast<TS3BaseGame::QueryValueA>(*reinterpret_cast<DWORD*>(base + TS3BaseGame::QuerySlotRva));
    size = 4; value = 0;
    Check(hooked(key, "ProductID", nullptr, nullptr, reinterpret_cast<BYTE*>(&value), &size) == ERROR_SUCCESS && value == saved, "installed wrapper preserves unrelated real caller and null type");
    RegCloseKey(key);
    Check(RegDeleteKeyA(HKEY_CURRENT_USER, name) == ERROR_SUCCESS, "remove only fictitious HKCU key");
    VirtualFree(base, 0, MEM_RELEASE);
    std::printf("Base-game filter: %u checks passed; real HKCU reads, unchanged stored values, private PE IAT; no TS3/HKLM changes.\n", checks);
    return 0;
}
