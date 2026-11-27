#pragma once
#include <windows.h>
#include <intrin.h>
#include <cstdint>
#include <cstring>
#include <initializer_list>

// Steam 1.67.2.024037 only. The product discovery routines read ProductID
// through this import before building resource paths and the native product mask.
// No registry value or executable instruction is modified.
namespace TS3BaseGame {
using QueryValueA = LSTATUS (WINAPI*)(HKEY, LPCSTR, LPDWORD, LPDWORD, LPBYTE, LPDWORD);
static QueryValueA originalQuery = nullptr;
static unsigned char* imageBase = nullptr;
static constexpr DWORD QuerySlotRva = 0x00b9508c;
static constexpr DWORD DirectoryReturnRva = 0x003d0e61;
static constexpr DWORD ExeReturnRva = 0x003d10cd;
static constexpr DWORD ProductReturnRvas[] = {0x003d0a6e, 0x003d0c25, DirectoryReturnRva, ExeReturnRva, 0x003d1842};

static bool ProductCaller(const void* caller, const unsigned char* base) {
    const uintptr_t address = reinterpret_cast<uintptr_t>(caller);
    const uintptr_t start = reinterpret_cast<uintptr_t>(base);
    if (!base) return false;
    for (DWORD rva : ProductReturnRvas) if (address == start + rva) return true;
    return false;
}
static LSTATUS FilterResult(LSTATUS status, const void* caller, const unsigned char* base,
    LPCSTR name, DWORD type, LPBYTE data, LPDWORD length, DWORD capacity) {
    if (status != ERROR_SUCCESS || !ProductCaller(caller, base) || !name || _stricmp(name, "ProductID") ||
        type != REG_DWORD || !data || !length || *length != sizeof(DWORD) || capacity < sizeof(DWORD)) return status;
    DWORD product = 0; memcpy(&product, data, sizeof(product));
    if (product == 1 || product == 1001) return status;
    memset(data, 0, sizeof(product));
    return ERROR_FILE_NOT_FOUND;
}
__declspec(noinline) static LSTATUS WINAPI QueryHook(HKEY key, LPCSTR name, LPDWORD reserved,
    LPDWORD type, LPBYTE data, LPDWORD length) {
    const void* caller = _ReturnAddress();
    if (!ProductCaller(caller, imageBase)) return originalQuery(key, name, reserved, type, data, length);
    DWORD localType = 0, capacity = length ? *length : 0;
    LPDWORD observedType = type ? type : &localType;
    LSTATUS status = originalQuery(key, name, reserved, observedType, data, length);
    if (status != ERROR_SUCCESS) return status;
    return FilterResult(status, caller, imageBase, name, *observedType, data, length, capacity);
}
static bool Within(DWORD rva, size_t length, DWORD size) {
    return rva < size && length <= static_cast<size_t>(size - rva);
}
static bool Install(HMODULE module) {
    auto base = reinterpret_cast<unsigned char*>(module);
    if (!base) return false;
    auto dos = reinterpret_cast<IMAGE_DOS_HEADER*>(base);
    if (dos->e_magic != IMAGE_DOS_SIGNATURE || dos->e_lfanew < sizeof(IMAGE_DOS_HEADER) || dos->e_lfanew > 4096) return false;
    auto nt = reinterpret_cast<IMAGE_NT_HEADERS32*>(base + dos->e_lfanew);
    if (nt->Signature != IMAGE_NT_SIGNATURE || nt->FileHeader.Machine != IMAGE_FILE_MACHINE_I386 ||
        nt->OptionalHeader.Magic != IMAGE_NT_OPTIONAL_HDR32_MAGIC) return false;
    const DWORD size = nt->OptionalHeader.SizeOfImage;
    if (!Within(QuerySlotRva, sizeof(DWORD), size)) return false;
    for (DWORD after : ProductReturnRvas) {
        if (!Within(after - 6, 6, size) || base[after - 6] != 0xff || base[after - 5] != 0x15) return false;
        DWORD operand = 0; memcpy(&operand, base + after - 4, sizeof(operand));
        if (operand != reinterpret_cast<uintptr_t>(base + QuerySlotRva)) return false;
    }
    const auto directory = nt->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_IMPORT];
    if (!Within(directory.VirtualAddress, directory.Size, size) || directory.Size < sizeof(IMAGE_IMPORT_DESCRIPTOR)) return false;
    DWORD* selected = nullptr;
    for (DWORD offset = 0; offset + sizeof(IMAGE_IMPORT_DESCRIPTOR) <= directory.Size; offset += sizeof(IMAGE_IMPORT_DESCRIPTOR)) {
        auto descriptor = reinterpret_cast<IMAGE_IMPORT_DESCRIPTOR*>(base + directory.VirtualAddress + offset);
        if (!descriptor->Name) break;
        if (!descriptor->OriginalFirstThunk || !descriptor->FirstThunk) return false;
        for (DWORD index = 0; ; ++index) {
            const uint64_t lookupRva = static_cast<uint64_t>(descriptor->OriginalFirstThunk) + index * 4ULL;
            const uint64_t slotRva = static_cast<uint64_t>(descriptor->FirstThunk) + index * 4ULL;
            if (lookupRva > MAXDWORD || slotRva > MAXDWORD || !Within(static_cast<DWORD>(lookupRva), 4, size) || !Within(static_cast<DWORD>(slotRva), 4, size)) return false;
            DWORD lookup = *reinterpret_cast<DWORD*>(base + lookupRva);
            if (!lookup) break;
            if (IMAGE_SNAP_BY_ORDINAL32(lookup)) continue;
            if (!Within(lookup, sizeof(WORD) + 17, size)) return false;
            const char* name = reinterpret_cast<const char*>(base + lookup + sizeof(WORD));
            if (memcmp(name, "RegQueryValueExA", 16) || name[16]) continue;
            if (slotRva != QuerySlotRva || selected) return false;
            selected = reinterpret_cast<DWORD*>(base + slotRva);
        }
    }
    if (!selected || !*selected) return false;
    if (*selected == reinterpret_cast<uintptr_t>(&QueryHook)) return imageBase == base && originalQuery;
    DWORD protection = 0;
    if (!VirtualProtect(selected, sizeof(DWORD), PAGE_READWRITE, &protection)) return false;
    originalQuery = reinterpret_cast<QueryValueA>(*selected); imageBase = base;
    InterlockedExchange(reinterpret_cast<volatile LONG*>(selected), static_cast<LONG>(reinterpret_cast<uintptr_t>(&QueryHook)));
    DWORD ignored = 0;
    return VirtualProtect(selected, sizeof(DWORD), protection, &ignored) != FALSE;
}
}
