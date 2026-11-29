// Isolated native HTTP/TCP test. No TS3 process is opened or modified.
#include "ring_bridge.cpp"
#include <cstdlib>
static int checks = 0;
static void RequireNetwork(bool condition, const char* message) {
    ++checks;
    if (!condition) { fprintf(stderr, "FAIL: %s win32=%lu\n", message, GetLastError()); std::exit(1); }
}
static void WriteFixture(const std::wstring& path, const std::vector<unsigned char>& bytes) {
    HANDLE file = CreateFileW(path.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr);
    DWORD written = 0;
    RequireNetwork(file != INVALID_HANDLE_VALUE && WriteFile(file, bytes.data(), static_cast<DWORD>(bytes.size()), &written, nullptr) && written == bytes.size(), "write local fixture");
    CloseHandle(file);
}
static uint32_t NativeTransfer(volatile unsigned char* ring, uint32_t operation, const std::wstring& path, DWORD& error, SOCKET heartbeatSocket = INVALID_SOCKET) {
    auto mailbox = reinterpret_cast<FileMailbox*>(const_cast<unsigned char*>(ring + FileMailboxOffset));
    memset(mailbox, 0, sizeof(*mailbox)); mailbox->operation = operation; wcscpy_s(mailbox->source, path.c_str());
    MemoryBarrier(); InterlockedExchange(&mailbox->state, 1);
    ULONGLONG started = GetTickCount64(); unsigned heartbeats = 0;
    while (mailbox->state != 2 && GetTickCount64() - started < 10000) {
        ServiceNativeMailbox(ring);
        if (heartbeatSocket != INVALID_SOCKET) {
            RequireNetwork(ProbeRelayHeartbeat(heartbeatSocket, ring, GetTickCount64(), 500), "TCP heartbeat must remain responsive during HTTP transfer");
            ++heartbeats;
        }
        Sleep(50);
    }
    RequireNetwork(mailbox->state == 2, "async artifact mailbox must complete");
    if (heartbeatSocket != INVALID_SOCKET) RequireNetwork(heartbeats >= 10, "slow HTTP fixture must exercise concurrent heartbeat repeatedly");
    error = mailbox->error; return mailbox->result;
}
int main() {
    auto config = TS3Network::ReadConfiguration();
    RequireNetwork(config.mode && config.valid, "server-issued network configuration must validate");
    RequireNetwork(TS3Network::Identity(config) == "731000001-361234567890", "bridge identity must be server-issued instead of process PID");
    RequireNetwork(TS3Network::Hello(config, "old-pid") == "HELLO 731000001-361234567890 " + std::string(64, 'a') + "\n", "bridge and overlay must use identical authenticated HELLO helper");
    std::vector<unsigned char> memory(RequiredRingBytes, 0); auto ring = memory.data();
    PublishPlayerConfiguration(ring);
    auto configuration = reinterpret_cast<PlayerConfiguration*>(ring + PlayerConfigurationOffset);
    RequireNetwork(configuration->magic == 0x3243504d && configuration->slot == 1 && !wcscmp(configuration->playerId, L"player-1"), "MPC2 must preserve offsets and carry server identity");
    WSADATA ws = {}; RequireNetwork(WSAStartup(MAKEWORD(2, 2), &ws) == 0, "start winsock fixture");
    SOCKET socket = TS3Network::Connect(config.host, config.eventPort);
    char line[160] = {};
    RequireNetwork(socket != INVALID_SOCKET && SendLine(socket, TS3Network::Hello(config, "legacy").c_str()) && ReadLine(socket, line, sizeof(line), ring, 1000) && !strcmp(line, "WELCOME\n"), "DNS TCP transport and authenticated handshake");
    std::vector<unsigned char> bytes(131089);
    for (size_t index = 0; index < bytes.size(); ++index) bytes[index] = static_cast<unsigned char>((index * 17 + 3) & 255);
    std::wstring own = config.cache + L"\\player-1.package"; WriteFixture(own, bytes);
    DWORD error = 0;
    RequireNetwork(NativeTransfer(ring, 9, own, error, socket) == 1 && error == 0, "upload binary package while retaining heartbeat");
    RequireNetwork(NativeTransfer(ring, 9, own, error) == 1 && error == 0, "identical upload is idempotent");
    std::wstring remote = config.cache + L"\\player-2.package";
    RequireNetwork(NativeTransfer(ring, 10, remote, error) == 1 && error == 0, "download peer package into isolated cache");
    const std::wstring retryUpload = config.cache + L"\\actions\\retry-upload.wire";
    CreateDirectoryW((config.cache + L"\\actions").c_str(), nullptr);
    WriteFixture(retryUpload, bytes);
    RequireNetwork(NativeTransfer(ring, 9, retryUpload, error) == 1 && error == 0, "idempotent upload retries transient gateway response");
    RequireNetwork(NativeTransfer(ring, 10, config.cache + L"\\actions\\retry-download.wire", error) == 1 && error == 0,
        "download retries transient gateway response");
    TS3Network::FileHandle input(CreateFileW(remote.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr));
    TS3Network::Sha256 expected; expected.Add(bytes.data(), static_cast<DWORD>(bytes.size()));
    RequireNetwork(input.value != INVALID_HANDLE_VALUE && TS3Network::HashFile(input.value, error) == expected.Finish(), "peer binary bytes must survive HTTP exactly");
    RequireNetwork(NativeTransfer(ring, 10, remote, error) == 1 && !error, "verified immutable cache is reusable");
    RequireNetwork(NativeTransfer(ring, 10, config.cache + L"\\actions\\missing.wire", error) == 2 && error == 0, "authenticated404 must be distinct from network failure");
    const std::wstring bad = config.cache + L"\\actions\\bad-sha.wire";
    RequireNetwork(NativeTransfer(ring, 10, bad, error) == 0 && error == ERROR_CRC && GetFileAttributesW(bad.c_str()) == INVALID_FILE_ATTRIBUTES, "corrupt HTTP content must never publish local cache file");
    RequireNetwork(NativeTransfer(ring, 10, config.cache + L"\\actions\\too-large.wire", error) == 0 && error == ERROR_INVALID_DATA, "oversize response rejected before writing");
    RequireNetwork(NativeTransfer(ring, 10, config.cache + L"\\actions\\redirect.wire", error) == 0, "redirects must not forward room credentials");
    RequireNetwork(NativeTransfer(ring, 10, config.cache + L"\\..\\outside.package", error) == 0 && error == ERROR_ACCESS_DENIED, "cache traversal must never reach HTTP or other files");
    auto unauthorized = config; unauthorized.token = std::wstring(64, L'b');
    RequireNetwork(TS3Network::TransferArtifact(unauthorized, 10, config.cache + L"\\actions\\unauthorized.wire", error) == 0 && error == ERROR_ACCESS_DENIED, "unauthorized response must not become a missing artifact");
    TS3Network::Configuration legacy;
    RequireNetwork(TS3Network::Hello(legacy, "42-43") == "HELLO 42-43\n", "legacy isolated test handshake preserved");
    closesocket(socket); WSACleanup();
    printf("Native network: %d checks passed (real HTTP/TCP, isolated caches, SHA256, auth, bounds, async heartbeat; no TS3).\n", checks);
    return 0;
}
