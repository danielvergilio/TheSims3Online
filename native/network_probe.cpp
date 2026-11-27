#define WIN32_LEAN_AND_MEAN
#include <winsock2.h>
#include <windows.h>
#include <cstdio>
#include <cstring>

namespace {
void Log(const char* message) {
    char directory[MAX_PATH] = {};
    if (!GetTempPathA(MAX_PATH, directory)) return;
    char path[MAX_PATH] = {};
    if (sprintf_s(path, "%sTS3NetworkProbe.log", directory) < 0) return;
    FILE* file = nullptr;
    if (fopen_s(&file, path, "a") == 0 && file) {
        SYSTEMTIME now;
        GetLocalTime(&now);
        fprintf(file, "%04u-%02u-%02u %02u:%02u:%02u pid=%lu %s\n", now.wYear, now.wMonth, now.wDay, now.wHour, now.wMinute, now.wSecond, GetCurrentProcessId(), message);
        fclose(file);
    }
}

DWORD WINAPI Run(LPVOID) {
    Log("DLL carregada; iniciando teste TCP local");
    WSADATA data;
    if (WSAStartup(MAKEWORD(2, 2), &data) != 0) { Log("WSAStartup falhou"); return 1; }
    SOCKET socketHandle = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (socketHandle == INVALID_SOCKET) { Log("socket falhou"); WSACleanup(); return 1; }
    DWORD timeout = 3000;
    setsockopt(socketHandle, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&timeout), sizeof(timeout));
    sockaddr_in address = {};
    address.sin_family = AF_INET;
    address.sin_port = htons(47633);
    address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    if (connect(socketHandle, reinterpret_cast<sockaddr*>(&address), sizeof(address)) == SOCKET_ERROR) {
        Log("servidor local indisponivel em 127.0.0.1:47633");
    } else {
        const char hello[] = "TS3NET/1 HELLO\n";
        int sent = 0;
        const int length = static_cast<int>(strlen(hello));
        while (sent < length) {
            int count = send(socketHandle, hello + sent, length - sent, 0);
            if (count <= 0) break;
            sent += count;
        }
        char response[128] = {};
        int received = 0;
        while (sent == length && received < static_cast<int>(sizeof(response) - 1) && !strchr(response, '\n')) {
            int count = recv(socketHandle, response + received, static_cast<int>(sizeof(response) - 1) - received, 0);
            if (count <= 0) break;
            received += count;
        }
        if (strcmp(response, "TS3NET/1 WELCOME\n") == 0) Log("HANDSHAKE_OK servidor local respondeu");
        else Log("handshake falhou ou resposta incompleta");
    }
    closesocket(socketHandle);
    WSACleanup();
    return 0;
}
}

BOOL WINAPI DllMain(HINSTANCE module, DWORD reason, LPVOID) {
    if (reason == DLL_PROCESS_ATTACH) {
        DisableThreadLibraryCalls(module);
        HANDLE thread = CreateThread(nullptr, 0, Run, nullptr, 0, nullptr);
        if (thread) CloseHandle(thread);
    }
    return TRUE;
}
