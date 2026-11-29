#pragma once
// Transport shared by the ASI bridge and overlay. The game still owns its
// local files; only immutable room artifacts are uploaded/downloaded here.
#include <ws2tcpip.h>
#include <shlobj.h>
#include <winhttp.h>
#include <bcrypt.h>
#include <string>
#include <vector>
#include <map>
#include <cwctype>
#pragma comment(lib, "winhttp.lib")
#pragma comment(lib, "bcrypt.lib")
#pragma comment(lib, "shell32.lib")

namespace TS3Network {
inline std::wstring Environment(const wchar_t* name) {
    wchar_t value[4096] = {};
    DWORD length = GetEnvironmentVariableW(name, value, 4096);
    return length && length < 4096 ? std::wstring(value, length) : std::wstring();
}
inline bool Digits(const std::wstring& value, size_t limit) {
    if (value.empty() || value.size() > limit) return false;
    for (wchar_t c : value) if (c < L'0' || c > L'9') return false;
    return true;
}
inline bool Hex(const std::wstring& value) {
    if (value.size() != 64) return false;
    for (wchar_t c : value) if (!((c >= L'0' && c <= L'9') || (c >= L'a' && c <= L'f'))) return false;
    return true;
}
inline bool Slug(const std::wstring& value) {
    if (value.empty() || value.size() > 96) return false;
    for (wchar_t c : value) if (!((c >= L'a' && c <= L'z') || (c >= L'A' && c <= L'Z') ||
        (c >= L'0' && c <= L'9') || c == L'-' || c == L'_')) return false;
    return true;
}
inline std::string Ascii(const std::wstring& value) {
    std::string result;
    for (wchar_t c : value) { if (c > 127) return std::string(); result += static_cast<char>(c); }
    return result;
}
inline std::wstring FullPath(const std::wstring& value) {
    wchar_t buffer[2048] = {};
    DWORD count = GetFullPathNameW(value.c_str(), 2048, buffer, nullptr);
    return count && count < 2048 ? std::wstring(buffer, count) : std::wstring();
}
inline unsigned short Port(const wchar_t* variable, unsigned short fallback, bool& valid) {
    std::wstring value = Environment(variable);
    if (value.empty()) return fallback;
    if (!Digits(value, 5)) { valid = false; return 0; }
    unsigned long result = wcstoul(value.c_str(), nullptr, 10);
    if (!result || result > 65535) { valid = false; return 0; }
    return static_cast<unsigned short>(result);
}
struct Configuration {
    bool mode = false, valid = true, secure = false;
    std::wstring url, host, room, token, client, nonce, cache;
    INTERNET_PORT httpPort = 0;
    unsigned short eventPort = 47637, chatPort = 47638;
};
inline Configuration ReadConfiguration() {
    Configuration config;
    config.url = Environment(L"TS3_MP_SERVER_URL"); config.mode = !config.url.empty();
    if (!config.mode) return config;
    config.room = Environment(L"TS3_MP_ROOM_ID"); config.token = Environment(L"TS3_MP_AUTH_TOKEN");
    config.client = Environment(L"TS3_MP_CLIENT_ID"); config.nonce = Environment(L"TS3_MP_CONNECTION_NONCE");
    config.cache = FullPath(Environment(L"TS3_MP_SESSION_DIR"));
    while (config.cache.size() > 3 && (config.cache.back() == L'\\' || config.cache.back() == L'/')) config.cache.pop_back();
    URL_COMPONENTS parts = {}; parts.dwStructSize = sizeof(parts);
    parts.dwHostNameLength = parts.dwUrlPathLength = parts.dwExtraInfoLength = parts.dwUserNameLength = parts.dwPasswordLength = static_cast<DWORD>(-1);
    if (!WinHttpCrackUrl(config.url.c_str(), 0, 0, &parts) ||
        (parts.nScheme != INTERNET_SCHEME_HTTP && parts.nScheme != INTERNET_SCHEME_HTTPS) ||
        parts.dwUserNameLength || parts.dwPasswordLength || parts.dwExtraInfoLength ||
        (parts.dwUrlPathLength && std::wstring(parts.lpszUrlPath, parts.dwUrlPathLength) != L"/")) config.valid = false;
    else {
        config.host.assign(parts.lpszHostName, parts.dwHostNameLength);
        config.httpPort = parts.nPort; config.secure = parts.nScheme == INTERNET_SCHEME_HTTPS;
    }
    std::wstring overrideHost = Environment(L"TS3_MP_SERVER_HOST");
    if (!overrideHost.empty()) config.host = overrideHost;
    config.eventPort = Port(L"TS3_MP_EVENT_PORT", 47647, config.valid);
    config.chatPort = Port(L"TS3_MP_CHAT_PORT", 47648, config.valid);
    if (!Slug(config.room) || !Hex(config.token) || !Digits(config.client, 10) || config.client == L"0" ||
        !Digits(config.nonce, 20) || config.host.empty() || config.cache.size() < 4 ||
        config.cache[1] != L':' || config.cache[2] != L'\\') config.valid = false;
    return config;
}
inline std::string Identity(const Configuration& config) { return Ascii(config.client) + "-" + Ascii(config.nonce); }
inline std::string Hello(const Configuration& config, const std::string& fallback) {
    return "HELLO " + (config.mode ? Identity(config) + " " + Ascii(config.token) : fallback) + "\n";
}

// DNS and connect have explicit bounds. The resolved address may be IPv4 or
// IPv6; localhost is simply another configured endpoint in the local pair test.
struct DnsQuery {
    OVERLAPPED overlapped = {};
    volatile LONG references = 2;
    HANDLE complete = nullptr, cancellation = nullptr;
    ADDRINFOEXW hints = {};
    PADDRINFOEXW addresses = nullptr;
    std::wstring host, service;
    DWORD error = 0;
};
inline void ReleaseDns(DnsQuery* query) {
    if (InterlockedDecrement(&query->references)) return;
    if (query->addresses) FreeAddrInfoExW(query->addresses);
    CloseHandle(query->complete); delete query; WSACleanup();
}
inline void WINAPI DnsComplete(DWORD error, DWORD, OVERLAPPED* overlapped) {
    DnsQuery* query = reinterpret_cast<DnsQuery*>(overlapped);
    query->error = error; MemoryBarrier(); SetEvent(query->complete); ReleaseDns(query);
}
inline PADDRINFOEXW Resolve(const std::wstring& host, unsigned short port, DWORD timeout) {
    WSADATA startup = {}; if (WSAStartup(MAKEWORD(2, 2), &startup)) return nullptr;
    DnsQuery* query = new DnsQuery(); query->host = host;
    wchar_t service[8] = {}; swprintf_s(service, L"%hu", port); query->service = service;
    query->hints.ai_family = AF_UNSPEC; query->hints.ai_socktype = SOCK_STREAM; query->hints.ai_protocol = IPPROTO_TCP;
    query->complete = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    if (!query->complete) { delete query; WSACleanup(); return nullptr; }
    int result = GetAddrInfoExW(query->host.c_str(), query->service.c_str(), NS_DNS, nullptr, &query->hints,
        &query->addresses, nullptr, &query->overlapped, DnsComplete, &query->cancellation);
    if (result != WSA_IO_PENDING) DnsComplete(result, 0, &query->overlapped);
    PADDRINFOEXW addresses = nullptr;
    if (WaitForSingleObject(query->complete, timeout) == WAIT_OBJECT_0) {
        if (!query->error) { addresses = query->addresses; query->addresses = nullptr; }
    } else {
        // Cancellation completion may race timeout. Its own reference keeps the
        // query, event and Winsock lifetime valid without blocking this worker.
        GetAddrInfoExCancel(&query->cancellation);
    }
    ReleaseDns(query); return addresses;
}
inline SOCKET Connect(const std::wstring& host, unsigned short port, DWORD timeout = 3000) {
    PADDRINFOEXW addresses = Resolve(host, port, timeout);
    if (!addresses) return INVALID_SOCKET;
    const ULONGLONG deadline = GetTickCount64() + timeout;
    SOCKET connected = INVALID_SOCKET;
    for (auto entry = addresses; entry && GetTickCount64() < deadline; entry = entry->ai_next) {
        SOCKET socket = ::socket(entry->ai_family, entry->ai_socktype, entry->ai_protocol);
        if (socket == INVALID_SOCKET) continue;
        u_long nonblocking = 1; ioctlsocket(socket, FIONBIO, &nonblocking);
        bool accepted = ::connect(socket, entry->ai_addr, static_cast<int>(entry->ai_addrlen)) == 0;
        if (!accepted && WSAGetLastError() == WSAEWOULDBLOCK) {
            fd_set writable, failed; FD_ZERO(&writable); FD_ZERO(&failed); FD_SET(socket, &writable); FD_SET(socket, &failed);
            const ULONGLONG now = GetTickCount64();
            ULONGLONG remaining = now < deadline ? deadline - now : 0;
            timeval wait = {}; wait.tv_sec = static_cast<long>(remaining / 1000); wait.tv_usec = static_cast<long>((remaining % 1000) * 1000);
            if (select(0, nullptr, &writable, &failed, &wait) > 0 && FD_ISSET(socket, &writable)) {
                int error = 0, length = sizeof(error);
                accepted = getsockopt(socket, SOL_SOCKET, SO_ERROR, reinterpret_cast<char*>(&error), &length) == 0 && !error;
            }
        }
        if (accepted) { nonblocking = 0; ioctlsocket(socket, FIONBIO, &nonblocking); connected = socket; break; }
        closesocket(socket);
    }
    FreeAddrInfoExW(addresses);
    return connected;
}

inline bool NoReparsePath(const std::wstring& path) {
    for (size_t end = 3; end <= path.size(); ++end) {
        if (end != path.size() && path[end] != L'\\') continue;
        DWORD flags = GetFileAttributesW(path.substr(0, end).c_str());
        if (flags != INVALID_FILE_ATTRIBUTES && (flags & FILE_ATTRIBUTE_REPARSE_POINT)) return false;
    }
    return true;
}
inline bool ArtifactPath(const Configuration& config, const std::wstring& requested, std::wstring& local, std::wstring& key) {
    if (!config.mode || !config.valid || requested.empty() || requested.find(L'\0') != std::wstring::npos) return false;
    local = FullPath(requested);
    const std::wstring prefix = config.cache + L"\\";
    if (local.size() <= prefix.size() || _wcsnicmp(local.c_str(), prefix.c_str(), prefix.size()) || !NoReparsePath(local)) return false;
    key = local.substr(prefix.size());
    for (wchar_t& c : key) if (c == L'\\') c = L'/';
    size_t at = 0;
    while (at < key.size()) {
        size_t end = key.find(L'/', at); if (end == std::wstring::npos) end = key.size();
        const std::wstring component = key.substr(at, end - at);
        if (component.empty() || component == L"." || component == L".." || component.back() == L'.' || component.back() == L' ') return false;
        for (wchar_t c : component) if (!((c >= L'a' && c <= L'z') || (c >= L'A' && c <= L'Z') ||
            (c >= L'0' && c <= L'9') || c == L'-' || c == L'_' || c == L'.')) return false;
        at = end + 1;
    }
    return !key.empty();
}
struct InternetHandle {
    HINTERNET value;
    explicit InternetHandle(HINTERNET handle) : value(handle) { }
    ~InternetHandle() { if (value) WinHttpCloseHandle(value); }
    InternetHandle(const InternetHandle&) = delete;
    InternetHandle& operator=(const InternetHandle&) = delete;
};
struct Sha256 {
    BCRYPT_ALG_HANDLE algorithm = nullptr; BCRYPT_HASH_HANDLE hash = nullptr;
    std::vector<unsigned char> object;
    Sha256() {
        DWORD size = 0, count = 0;
        if (BCryptOpenAlgorithmProvider(&algorithm, BCRYPT_SHA256_ALGORITHM, nullptr, 0) < 0 ||
            BCryptGetProperty(algorithm, BCRYPT_OBJECT_LENGTH, reinterpret_cast<PUCHAR>(&size), sizeof(size), &count, 0) < 0) return;
        object.resize(size);
        if (BCryptCreateHash(algorithm, &hash, object.data(), size, nullptr, 0, 0) < 0) hash = nullptr;
    }
    ~Sha256() { if (hash) BCryptDestroyHash(hash); if (algorithm) BCryptCloseAlgorithmProvider(algorithm, 0); }
    bool Add(const void* bytes, DWORD count) { return hash && BCryptHashData(hash, reinterpret_cast<PUCHAR>(const_cast<void*>(bytes)), count, 0) >= 0; }
    std::wstring Finish() {
        unsigned char digest[32] = {}; if (!hash || BCryptFinishHash(hash, digest, sizeof(digest), 0) < 0) return std::wstring();
        const wchar_t alphabet[] = L"0123456789abcdef"; std::wstring result;
        for (unsigned char byte : digest) { result += alphabet[byte >> 4]; result += alphabet[byte & 15]; }
        return result;
    }
};
struct FileHandle {
    HANDLE value;
    explicit FileHandle(HANDLE handle) : value(handle) { }
    ~FileHandle() { if (value != INVALID_HANDLE_VALUE) CloseHandle(value); }
    FileHandle(const FileHandle&) = delete;
    FileHandle& operator=(const FileHandle&) = delete;
};
struct VerifiedFile { DWORD sizeHigh, sizeLow; FILETIME modified; std::wstring sha; };
inline std::map<std::wstring, VerifiedFile>& VerifiedFiles() { static std::map<std::wstring, VerifiedFile> files; return files; }
inline bool FileInfo(const std::wstring& path, WIN32_FILE_ATTRIBUTE_DATA& data) {
    return GetFileAttributesExW(path.c_str(), GetFileExInfoStandard, &data) && !(data.dwFileAttributes & (FILE_ATTRIBUTE_DIRECTORY | FILE_ATTRIBUTE_REPARSE_POINT));
}
inline bool Cached(const std::wstring& path) {
    auto found = VerifiedFiles().find(path); WIN32_FILE_ATTRIBUTE_DATA data = {};
    return found != VerifiedFiles().end() && FileInfo(path, data) && data.nFileSizeHigh == found->second.sizeHigh &&
        data.nFileSizeLow == found->second.sizeLow && CompareFileTime(&data.ftLastWriteTime, &found->second.modified) == 0;
}
inline void Remember(const std::wstring& path, const std::wstring& sha) {
    WIN32_FILE_ATTRIBUTE_DATA data = {}; if (!FileInfo(path, data)) return;
    VerifiedFile value = {data.nFileSizeHigh, data.nFileSizeLow, data.ftLastWriteTime, sha}; VerifiedFiles()[path] = value;
}
inline std::wstring HashFile(HANDLE file, DWORD& error) {
    Sha256 hash; unsigned char bytes[65536];
    for (;;) { DWORD count = 0; if (!ReadFile(file, bytes, sizeof(bytes), &count, nullptr)) { error = GetLastError(); return std::wstring(); }
        if (!count) break; if (!hash.Add(bytes, count)) { error = ERROR_INVALID_DATA; return std::wstring(); } }
    std::wstring result = hash.Finish(); if (result.empty()) error = ERROR_INVALID_DATA; return result;
}
inline bool RemainingTimeout(HINTERNET request, ULONGLONG deadline, DWORD& error) {
    ULONGLONG now = GetTickCount64(); if (now >= deadline) { error = ERROR_TIMEOUT; return false; }
    DWORD wait = static_cast<DWORD>((deadline - now) < 15000 ? deadline - now : 15000);
    return WinHttpSetOption(request, WINHTTP_OPTION_RECEIVE_TIMEOUT, &wait, sizeof(wait)) &&
        WinHttpSetOption(request, WINHTTP_OPTION_SEND_TIMEOUT, &wait, sizeof(wait));
}

// This function runs only on the dedicated artifact thread, never on the
// heartbeat/event worker. Return2 is reserved for an authenticated remote404.
inline uint32_t TransferArtifactOnce(const Configuration& config, uint32_t operation, const std::wstring& requested,
    ULONGLONG deadline, DWORD& error) {
    error = ERROR_SUCCESS; std::wstring local, key;
    if ((operation != 9 && operation != 10) || !ArtifactPath(config, requested, local, key)) { error = ERROR_ACCESS_DENIED; return 0; }
    if (operation == 10 && Cached(local)) return 1;
    const bool upload = operation == 9;
    const bool package = key.size() >= 8 && !_wcsicmp(key.c_str() + key.size() - 8, L".package");
    const DWORD limit = package ? 64 * 1024 * 1024 : 4 * 1024 * 1024;
    InternetHandle session(WinHttpOpen(L"TS3Multiplayer/1", WINHTTP_ACCESS_TYPE_NO_PROXY, WINHTTP_NO_PROXY_NAME, WINHTTP_NO_PROXY_BYPASS, 0));
    if (!session.value || !WinHttpSetTimeouts(session.value, 5000, 5000, 15000, 15000)) { error = GetLastError(); return 0; }
    InternetHandle connection(WinHttpConnect(session.value, config.host.c_str(), config.httpPort, 0));
    std::wstring route = L"/rooms/" + config.room + L"/artifacts/" + key;
    InternetHandle request(connection.value ? WinHttpOpenRequest(connection.value, upload ? L"PUT" : L"GET", route.c_str(), nullptr,
        WINHTTP_NO_REFERER, WINHTTP_DEFAULT_ACCEPT_TYPES, config.secure ? WINHTTP_FLAG_SECURE : 0) : nullptr);
    DWORD noRedirect = WINHTTP_OPTION_REDIRECT_POLICY_NEVER;
    if (!connection.value || !request.value || !WinHttpSetOption(request.value, WINHTTP_OPTION_REDIRECT_POLICY, &noRedirect, sizeof(noRedirect))) { error = GetLastError(); return 0; }
    std::wstring headers = L"Authorization: Bearer " + config.token + L"\r\n";
    std::wstring digest;
    FileHandle input(upload ? CreateFileW(local.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr) : INVALID_HANDLE_VALUE);
    DWORD length = 0;
    if (upload) {
        LARGE_INTEGER size = {};
        if (input.value == INVALID_HANDLE_VALUE || !GetFileSizeEx(input.value, &size)) { error = GetLastError(); return 0; }
        if (size.QuadPart < 0 || size.QuadPart > limit) { error = ERROR_FILE_TOO_LARGE; return 0; }
        length = static_cast<DWORD>(size.QuadPart); digest = HashFile(input.value, error); if (digest.empty()) return 0;
        LARGE_INTEGER zero = {}; if (!SetFilePointerEx(input.value, zero, nullptr, FILE_BEGIN)) { error = GetLastError(); return 0; }
        headers += L"Content-Type: application/octet-stream\r\nX-Content-SHA256: " + digest + L"\r\n";
    }
    if (!WinHttpSendRequest(request.value, headers.c_str(), static_cast<DWORD>(headers.size()), WINHTTP_NO_REQUEST_DATA, 0, length, 0)) { error = GetLastError(); return 0; }
    if (upload) {
        unsigned char bytes[65536]; DWORD total = 0;
        while (total < length) {
            DWORD count = 0, written = 0;
            if (!RemainingTimeout(request.value, deadline, error)) return 0;
            if (!ReadFile(input.value, bytes, static_cast<DWORD>((length - total) < sizeof(bytes) ? length - total : sizeof(bytes)), &count, nullptr) || !count ||
                !WinHttpWriteData(request.value, bytes, count, &written) || written != count) { error = GetLastError(); if (!error) error = ERROR_WRITE_FAULT; return 0; }
            total += written;
        }
    }
    if (!RemainingTimeout(request.value, deadline, error) || !WinHttpReceiveResponse(request.value, nullptr)) { if (!error) error = GetLastError(); return 0; }
    DWORD status = 0, statusBytes = sizeof(status);
    if (!WinHttpQueryHeaders(request.value, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER, WINHTTP_HEADER_NAME_BY_INDEX, &status, &statusBytes, WINHTTP_NO_HEADER_INDEX)) { error = GetLastError(); return 0; }
    if (!upload && status == 404) return 2;
    if (status != 200 && !(upload && status == 201)) {
        error = status == 401 || status == 403 ? ERROR_ACCESS_DENIED :
            status == 502 || status == 503 || status == 504 ? ERROR_RETRY : ERROR_INVALID_DATA;
        return 0;
    }
    if (upload) { Remember(local, digest); return 1; }
    wchar_t expected[65] = {}; DWORD expectedBytes = sizeof(expected), lengthBytes = sizeof(length);
    if (!WinHttpQueryHeaders(request.value, WINHTTP_QUERY_CUSTOM, L"X-Content-SHA256", expected, &expectedBytes, WINHTTP_NO_HEADER_INDEX) || !Hex(expected) ||
        !WinHttpQueryHeaders(request.value, WINHTTP_QUERY_CONTENT_LENGTH | WINHTTP_QUERY_FLAG_NUMBER, WINHTTP_HEADER_NAME_BY_INDEX, &length, &lengthBytes, WINHTTP_NO_HEADER_INDEX) || length > limit) { error = ERROR_INVALID_DATA; return 0; }
    std::wstring parent = local.substr(0, local.find_last_of(L'\\'));
    int created = SHCreateDirectoryExW(nullptr, parent.c_str(), nullptr);
    if ((created != ERROR_SUCCESS && created != ERROR_ALREADY_EXISTS && created != ERROR_FILE_EXISTS) || !NoReparsePath(local)) { error = ERROR_ACCESS_DENIED; return 0; }
    wchar_t suffix[80] = {}; swprintf_s(suffix, L".download-%lu-%llu", GetCurrentProcessId(), GetTickCount64());
    std::wstring temporary = local + suffix;
    HANDLE output = CreateFileW(temporary.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_NEW, FILE_ATTRIBUTE_TEMPORARY, nullptr);
    if (output == INVALID_HANDLE_VALUE) { error = GetLastError(); return 0; }
    Sha256 hash; unsigned char bytes[65536]; DWORD total = 0; bool success = true;
    for (;;) {
        DWORD count = 0, written = 0;
        if (!RemainingTimeout(request.value, deadline, error) || !WinHttpReadData(request.value, bytes, sizeof(bytes), &count)) { if (!error) error = GetLastError(); success = false; break; }
        if (!count) break;
        if (count > length - total || !hash.Add(bytes, count) || !WriteFile(output, bytes, count, &written, nullptr) || written != count) { error = ERROR_INVALID_DATA; success = false; break; }
        total += count;
    }
    digest = hash.Finish();
    if (success && (total != length || digest != expected)) { error = ERROR_CRC; success = false; }
    if (success && !FlushFileBuffers(output)) { error = GetLastError(); success = false; }
    CloseHandle(output);
    if (success) {
        DWORD existing = GetFileAttributesW(local.c_str());
        if (existing != INVALID_FILE_ATTRIBUTES) {
            FileHandle file(CreateFileW(local.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr));
            if (file.value == INVALID_HANDLE_VALUE || HashFile(file.value, error) != digest) { error = ERROR_FILE_EXISTS; success = false; }
            DeleteFileW(temporary.c_str());
        } else if (!MoveFileExW(temporary.c_str(), local.c_str(), MOVEFILE_WRITE_THROUGH)) { error = GetLastError(); success = false; }
    }
    if (!success) { DeleteFileW(temporary.c_str()); return 0; }
    Remember(local, digest); return 1;
}
inline bool TransientArtifactError(DWORD error) {
    return error == ERROR_RETRY || error == ERROR_WINHTTP_TIMEOUT || error == ERROR_WINHTTP_CONNECTION_ERROR ||
        error == ERROR_WINHTTP_CANNOT_CONNECT || error == ERROR_WINHTTP_NAME_NOT_RESOLVED ||
        error == ERROR_WINHTTP_RESEND_REQUEST || error == ERROR_WINHTTP_INVALID_SERVER_RESPONSE;
}
inline uint32_t TransferArtifact(const Configuration& config, uint32_t operation, const std::wstring& requested, DWORD& error) {
    const ULONGLONG deadline = GetTickCount64() + 60000;
    for (unsigned attempt = 0; attempt < 4; ++attempt) {
        uint32_t result = TransferArtifactOnce(config, operation, requested, deadline, error);
        if (result || !TransientArtifactError(error) || GetTickCount64() + 500 >= deadline || attempt == 3) return result;
        Sleep(250 * (attempt + 1));
    }
    return 0;
}
}
