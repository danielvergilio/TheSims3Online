#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <cstdlib>
#include <cwchar>

struct Search { DWORD pid; HWND hwnd; };
static BOOL CALLBACK FindWindowForProcess(HWND hwnd, LPARAM data) {
    Search* s = reinterpret_cast<Search*>(data);
    DWORD pid = 0; GetWindowThreadProcessId(hwnd, &pid);
    if (pid != s->pid || !IsWindowVisible(hwnd) || GetWindow(hwnd, GW_OWNER) != nullptr) return TRUE;
    wchar_t title[256] = {}; GetWindowTextW(hwnd, title, 256);
    if (!wcsstr(title, L"Sims")) return TRUE;
    s->hwnd = hwnd; return FALSE;
}
int wmain(int argc, wchar_t** argv) {
    if (argc != 3) return 2;
    const DWORD pids[] = {wcstoul(argv[1], nullptr, 10), wcstoul(argv[2], nullptr, 10)};
    if (!pids[0] || !pids[1] || pids[0] == pids[1]) return 2;
    SetProcessDPIAware();
    HANDLE processes[] = {OpenProcess(SYNCHRONIZE, FALSE, pids[0]), OpenProcess(SYNCHRONIZE, FALSE, pids[1])};
    if (!processes[0] || !processes[1]) return 3;
    HWND positioned[] = {nullptr, nullptr};
    while (WaitForSingleObject(processes[0], 0) == WAIT_TIMEOUT || WaitForSingleObject(processes[1], 0) == WAIT_TIMEOUT) {
        RECT work{};
        if (SystemParametersInfoW(SPI_GETWORKAREA, 0, &work, 0)) {
            const int width = work.right - work.left, height = work.bottom - work.top;
            for (int i = 0; i < 2; ++i) {
                Search search{pids[i], nullptr}; EnumWindows(FindWindowForProcess, reinterpret_cast<LPARAM>(&search));
                if (!search.hwnd) continue;
                const LONG_PTR style = GetWindowLongPtrW(search.hwnd, GWL_STYLE);
                const LONG_PTR resizable = style | WS_MAXIMIZEBOX | WS_THICKFRAME;
                if (style != resizable) {
                    SetWindowLongPtrW(search.hwnd, GWL_STYLE, resizable);
                    SetWindowPos(search.hwnd, nullptr, 0, 0, 0, 0,
                        SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED);
                }
                // Tile each game window once. Later resizing/maximizing belongs
                // to the player, even after restoring a maximized window.
                if (positioned[i] == search.hwnd) continue;
                positioned[i] = search.hwnd;
                if (IsIconic(search.hwnd) || IsZoomed(search.hwnd)) continue;
                const int x = work.left + (i ? width / 2 : 0), w = i ? width - width / 2 : width / 2;
                RECT current{}; GetWindowRect(search.hwnd, &current);
                if (current.left != x || current.top != work.top || current.right - current.left != w || current.bottom - current.top != height)
                    SetWindowPos(search.hwnd, nullptr, x, work.top, w, height, SWP_NOZORDER | SWP_NOACTIVATE);
            }
        }
        Sleep(2000);
    }
    CloseHandle(processes[0]); CloseHandle(processes[1]); return 0;
}
