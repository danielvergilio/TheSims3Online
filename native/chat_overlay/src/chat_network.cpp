#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <winsock2.h>
#include <windows.h>
#include <ws2tcpip.h>
#include "chat_network.h"
#include <atomic>
#include <cstring>
#include <deque>
#include <mutex>
#include <map>
#include <string>
#include <vector>
#include "../../network_transport.h"

namespace {
std::mutex mutex;
std::deque<std::string> incoming, outgoing;
std::deque<ChatNetwork::Bubble> bubbles;
std::string nickname;
std::map<unsigned long long, std::string> players;
std::atomic<bool> running(false), connected(false);
HANDLE worker = nullptr;
unsigned long long session = 0;
const char alphabet[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
std::string Encode(const std::string& input) {
    std::string result;
    for (size_t i = 0; i < input.size(); i += 3) {
        unsigned int n = static_cast<unsigned char>(input[i]) << 16;
        if (i + 1 < input.size()) n |= static_cast<unsigned char>(input[i + 1]) << 8;
        if (i + 2 < input.size()) n |= static_cast<unsigned char>(input[i + 2]);
        result += alphabet[(n >> 18) & 63]; result += alphabet[(n >> 12) & 63];
        result += i + 1 < input.size() ? alphabet[(n >> 6) & 63] : '=';
        result += i + 2 < input.size() ? alphabet[n & 63] : '=';
    }
    return result;
}
bool Decode(const std::string& input, std::string& output) {
    if (input.size() % 4 != 0 || input.size() > 2048) return false;
    output.clear();
    for (size_t i = 0; i < input.size(); i += 4) {
        unsigned int n = 0; int padding = 0;
        for (size_t j = 0; j < 4; ++j) {
            const char c = input[i + j];
            const char* found = c == '=' ? nullptr : strchr(alphabet, c);
            if (c == '=') { if (j < 2 || i + 4 != input.size()) return false; ++padding; n <<= 6; }
            else { if (!found || padding) return false; n = (n << 6) | static_cast<unsigned int>(found - alphabet); }
        }
        output += static_cast<char>((n >> 16) & 255);
        if (padding < 2) output += static_cast<char>((n >> 8) & 255);
        if (!padding) output += static_cast<char>(n & 255);
    }
    return true;
}
bool SendAll(SOCKET s, const std::string& line) {
    size_t sent = 0;
    while (sent < line.size()) { const int n = send(s, line.data() + sent, static_cast<int>(line.size() - sent), 0); if (n <= 0) return false; sent += n; }
    return true;
}
void QueueLine(const std::string& line) {
    std::lock_guard<std::mutex> lock(mutex);
    if (incoming.size() >= 256) incoming.pop_front();
    incoming.push_back(line);
}
DWORD WINAPI Run(LPVOID) {
    HMODULE pinnedModule = nullptr;
    GetModuleHandleExW(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_PIN,
        reinterpret_cast<LPCWSTR>(&Run), &pinnedModule);
    const TS3Network::Configuration network = TS3Network::ReadConfiguration();
    if (network.mode && !network.valid) { QueueLine("Sistema: configuracao de servidor invalida."); return 0; }
    WSADATA data{}; if (WSAStartup(MAKEWORD(2, 2), &data)) { QueueLine("Sistema: rede indisponivel."); return 0; }
    while (running) {
        SOCKET socketHandle = TS3Network::Connect(network.mode ? network.host : L"127.0.0.1", network.chatPort);
        if (socketHandle == INVALID_SOCKET) { Sleep(1000); continue; }
        DWORD timeout = 200; setsockopt(socketHandle, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&timeout), sizeof(timeout));
        setsockopt(socketHandle, SOL_SOCKET, SO_SNDTIMEO, reinterpret_cast<const char*>(&timeout), sizeof(timeout));
        const std::string hello = TS3Network::Hello(network, std::to_string(GetCurrentProcessId()) + "-" + std::to_string(session));
        if (SendAll(socketHandle, hello)) {
            std::string buffer;
            while (running) {
                std::string message;
                { std::lock_guard<std::mutex> lock(mutex); if (!outgoing.empty()) message = outgoing.front(); }
                if (!message.empty() && connected) {
                    if (!SendAll(socketHandle, "SAY " + Encode(message) + "\n")) break;
                    std::lock_guard<std::mutex> lock(mutex); if (!outgoing.empty()) outgoing.pop_front();
                }
                char bytes[1024]; int n = recv(socketHandle, bytes, sizeof(bytes), 0);
                if (n == 0) break;
                if (n < 0) { if (WSAGetLastError() == WSAETIMEDOUT || WSAGetLastError() == WSAEWOULDBLOCK) continue; break; }
                buffer.append(bytes, static_cast<size_t>(n));
                if (buffer.size() > 4096) break;
                size_t end;
                while ((end = buffer.find('\n')) != std::string::npos) {
                    std::string line = buffer.substr(0, end); buffer.erase(0, end + 1);
                    if (line.compare(0, 8, "WELCOME ") == 0) { std::lock_guard<std::mutex> lock(mutex); nickname = line.substr(8); connected = true; }
                    else if (line.compare(0, 5, "LINE ") == 0) { std::string decoded; if (Decode(line.substr(5), decoded)) QueueLine(decoded); }
                    else if (line.compare(0, 7, "PLAYER ") == 0) {
                        const size_t space = line.find(' ', 7);
                        if (space != std::string::npos) {
                            char* tail = nullptr;
                            const auto sim = _strtoui64(line.substr(7, space - 7).c_str(), &tail, 10);
                            std::string decoded;
                            if (sim > 0x5453335000000000ULL && sim <= 0x5453335000000008ULL &&
                                Decode(line.substr(space + 1), decoded) && !decoded.empty() && decoded.size() <= 128) {
                                std::lock_guard<std::mutex> lock(mutex); players[sim] = decoded;
                            }
                        }
                    }
                    else if (line.compare(0, 7, "REMOVE ") == 0) {
                        const auto sim = _strtoui64(line.substr(7).c_str(), nullptr, 10);
                        std::lock_guard<std::mutex> lock(mutex); players.erase(sim);
                    }
                    else if (line.compare(0, 7, "BUBBLE ") == 0) {
                        const size_t space = line.find(' ', 7);
                        if (space != std::string::npos) {
                            const std::string id = line.substr(7, space - 7); char* end = nullptr;
                            const unsigned long long sim = _strtoui64(id.c_str(), &end, 10);
                            std::string decoded;
                            if (sim && end && *end == '\0' && Decode(line.substr(space + 1), decoded)) {
                                std::lock_guard<std::mutex> lock(mutex);
                                if (bubbles.size() >= 32) bubbles.pop_front();
                                bubbles.push_back({sim, decoded});
                            }
                        }
                    }
                }
            }
        }
        if (connected.exchange(false)) QueueLine("Sistema: conexao interrompida; tentando reconectar.");
        { std::lock_guard<std::mutex> lock(mutex); players.clear(); }
        closesocket(socketHandle);
        if (running) Sleep(1000);
    }
    WSACleanup(); return 0;
}
}
namespace ChatNetwork {
void Start() { if (running.exchange(true)) return; session = GetTickCount64(); worker = CreateThread(nullptr, 0, Run, nullptr, 0, nullptr); if (!worker) running = false; }
void Stop() { running = false; if (worker) { WaitForSingleObject(worker, 3000); CloseHandle(worker); worker = nullptr; } }
bool Send(const std::string& message) { std::lock_guard<std::mutex> lock(mutex); if (!connected || outgoing.size() >= 64) return false; outgoing.push_back(message); return true; }
std::vector<std::string> Drain() { std::lock_guard<std::mutex> lock(mutex); std::vector<std::string> result(incoming.begin(), incoming.end()); incoming.clear(); return result; }
std::vector<Bubble> DrainBubbles() { std::lock_guard<std::mutex> lock(mutex); std::vector<Bubble> result(bubbles.begin(), bubbles.end()); bubbles.clear(); return result; }
std::string Name() { std::lock_guard<std::mutex> lock(mutex); return nickname; }
std::vector<Player> Players() { std::lock_guard<std::mutex> lock(mutex); std::vector<Player> result; for (const auto& player : players) result.push_back({player.first, player.second}); return result; }
bool Connected() { return connected; }
}
