#include "d3d9_hook.h"
#include "chat_overlay.h"
#include "logger.h"
#include "MinHook.h"
#include "imgui.h"
#include "imgui_impl_dx9.h"
#include "imgui_impl_win32.h"
#include <d3d9.h>
#include <atomic>
#include <thread>

extern LRESULT ImGui_ImplWin32_WndProcHandler(HWND, UINT, WPARAM, LPARAM);

namespace {
using EndSceneFn = HRESULT(__stdcall*)(IDirect3DDevice9*);
using ResetFn = HRESULT(__stdcall*)(IDirect3DDevice9*, D3DPRESENT_PARAMETERS*);

EndSceneFn g_originalEndScene = nullptr;
ResetFn g_originalReset = nullptr;
WNDPROC g_originalWndProc = nullptr;
HWND g_gameWindow = nullptr;
bool g_multiplayerRestrictions = false;
std::atomic<bool> g_initialized{false};
std::atomic<bool> g_installing{false};

LRESULT CALLBACK HookedWndProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
    if (g_multiplayerRestrictions && (msg == WM_KEYDOWN || msg == WM_KEYUP || msg == WM_SYSKEYDOWN || msg == WM_SYSKEYUP)) {
        if (wParam == VK_F2 || wParam == VK_F3 || wParam == VK_F5) return 0;
        if (wParam == 'S' && (GetKeyState(VK_CONTROL) & 0x8000)) return 0;
        if (wParam == 'C' && (GetKeyState(VK_CONTROL) & 0x8000) && (GetKeyState(VK_SHIFT) & 0x8000)) return 0;
    }
    if (msg == WM_KEYUP && wParam == VK_INSERT) {
        ChatOverlay::Toggle();
        return 0;
    }

    if (g_initialized.load()) {
        ImGui_ImplWin32_WndProcHandler(hwnd, msg, wParam, lParam);
        // Keyboard focus in the chat must not consume clicks on the world.
        // ImGui still sees every event so an outside click can release text focus.
        switch (msg) {
            case WM_MOUSEMOVE:
            case WM_LBUTTONDOWN:
            case WM_LBUTTONUP:
            case WM_LBUTTONDBLCLK:
            case WM_RBUTTONDOWN:
            case WM_RBUTTONUP:
            case WM_RBUTTONDBLCLK:
            case WM_MBUTTONDOWN:
            case WM_MBUTTONUP:
            case WM_MBUTTONDBLCLK:
            case WM_XBUTTONDOWN:
            case WM_XBUTTONUP:
            case WM_XBUTTONDBLCLK:
            case WM_MOUSEWHEEL:
            case WM_MOUSEHWHEEL:
                if (ChatOverlay::WantsMouseInput()) return 0;
                break;
            case WM_KEYDOWN:
            case WM_KEYUP:
            case WM_CHAR:
            case WM_SYSKEYDOWN:
            case WM_SYSKEYUP:
            case WM_SYSCHAR:
                if (ChatOverlay::WantsKeyboardInput()) return 0;
                break;
        }
    }
    // Escape is still delivered to ImGui so the chat can release focus, but
    // cannot open the engine's pause/options menu during a multiplayer session.
    if (g_multiplayerRestrictions && wParam == VK_ESCAPE &&
        (msg == WM_KEYDOWN || msg == WM_KEYUP || msg == WM_SYSKEYDOWN || msg == WM_SYSKEYUP)) return 0;
    return CallWindowProc(g_originalWndProc, hwnd, msg, wParam, lParam);
}

bool InitializeImGui(IDirect3DDevice9* device) {
    wchar_t multiplayer[4] = {};
    g_multiplayerRestrictions = GetEnvironmentVariableW(L"TS3_MP_SPAWN", multiplayer, 4) == 1 && multiplayer[0] == L'1';
    if (g_initialized.load()) return true;
    bool expected = false;
    if (!g_installing.compare_exchange_strong(expected, true)) return false;

    D3DDEVICE_CREATION_PARAMETERS params{};
    if (FAILED(device->GetCreationParameters(&params)) || !params.hFocusWindow) {
        Logger::Error("Não foi possível obter a janela do jogo.");
        g_installing.store(false);
        return false;
    }

    g_gameWindow = params.hFocusWindow;
    IMGUI_CHECKVERSION();
    ImGui::CreateContext();
    ImGuiIO& io = ImGui::GetIO();
    io.ConfigFlags |= ImGuiConfigFlags_NavEnableKeyboard;
    io.IniFilename = nullptr;
    ImGui::StyleColorsDark();

    if (!ImGui_ImplWin32_Init(g_gameWindow) || !ImGui_ImplDX9_Init(device)) {
        Logger::Error("Falha ao inicializar os backends do ImGui.");
        ImGui::DestroyContext();
        g_installing.store(false);
        return false;
    }

    SetLastError(0);
    g_originalWndProc = reinterpret_cast<WNDPROC>(
        SetWindowLongPtr(g_gameWindow, GWLP_WNDPROC, reinterpret_cast<LONG_PTR>(HookedWndProc))
    );
    if (!g_originalWndProc && GetLastError() != ERROR_SUCCESS) {
        Logger::Error("Falha ao instalar o hook de teclado/mouse.");
        ImGui_ImplDX9_Shutdown();
        ImGui_ImplWin32_Shutdown();
        ImGui::DestroyContext();
        g_installing.store(false);
        return false;
    }

    ChatOverlay::Initialize(g_gameWindow);
    g_initialized.store(true);
    g_installing.store(false);
    Logger::Info("ImGui inicializado dentro do TS3.");
    return true;
}

HRESULT __stdcall HookedEndScene(IDirect3DDevice9* device) {
    if (device && InitializeImGui(device)) {
        ImGui_ImplDX9_NewFrame();
        ImGui_ImplWin32_NewFrame();
        // The game retains its original backbuffer when Windows resizes the
        // window. Match ImGui's coordinates to that buffer and translate the
        // physical cursor so drawn controls and hit testing stay aligned.
        IDirect3DSurface9* target = nullptr;
        D3DSURFACE_DESC desc{};
        RECT client{};
        if (SUCCEEDED(device->GetRenderTarget(0, &target)) && target) {
            if (SUCCEEDED(target->GetDesc(&desc)) && GetClientRect(g_gameWindow, &client) && client.right > 0 && client.bottom > 0) {
                ImGuiIO& io = ImGui::GetIO();
                io.DisplaySize = ImVec2(static_cast<float>(desc.Width), static_cast<float>(desc.Height));
                POINT cursor{};
                if (GetForegroundWindow() == g_gameWindow && GetCursorPos(&cursor) && ScreenToClient(g_gameWindow, &cursor))
                    io.AddMousePosEvent(static_cast<float>(cursor.x) * desc.Width / client.right,
                                        static_cast<float>(cursor.y) * desc.Height / client.bottom);
            }
            target->Release();
        }
        ImGui::NewFrame();
        ChatOverlay::Render();
        ImGui::EndFrame();
        ImGui::Render();
        ImGui_ImplDX9_RenderDrawData(ImGui::GetDrawData());
    }
    return g_originalEndScene(device);
}

HRESULT __stdcall HookedReset(IDirect3DDevice9* device, D3DPRESENT_PARAMETERS* params) {
    if (g_initialized.load()) ImGui_ImplDX9_InvalidateDeviceObjects();
    const HRESULT result = g_originalReset(device, params);
    if (SUCCEEDED(result) && g_initialized.load()) ImGui_ImplDX9_CreateDeviceObjects();
    return result;
}

bool GetDeviceMethods(void** endScene, void** reset) {
    WNDCLASSEXA wc{sizeof(WNDCLASSEXA), CS_CLASSDC, DefWindowProcA, 0L, 0L,
                   GetModuleHandleA(nullptr), nullptr, nullptr, nullptr, nullptr,
                   "TS3ChatOverlayDummy", nullptr};
    RegisterClassExA(&wc);
    HWND hwnd = CreateWindowA(wc.lpszClassName, "", WS_OVERLAPPEDWINDOW,
                              0, 0, 100, 100, nullptr, nullptr, wc.hInstance, nullptr);
    if (!hwnd) {
        UnregisterClassA(wc.lpszClassName, wc.hInstance);
        return false;
    }

    IDirect3D9* d3d = Direct3DCreate9(D3D_SDK_VERSION);
    if (!d3d) {
        DestroyWindow(hwnd);
        UnregisterClassA(wc.lpszClassName, wc.hInstance);
        return false;
    }

    D3DPRESENT_PARAMETERS pp{};
    pp.Windowed = TRUE;
    pp.SwapEffect = D3DSWAPEFFECT_DISCARD;
    pp.hDeviceWindow = hwnd;

    IDirect3DDevice9* device = nullptr;
    HRESULT hr = d3d->CreateDevice(D3DADAPTER_DEFAULT, D3DDEVTYPE_HAL, hwnd,
        D3DCREATE_SOFTWARE_VERTEXPROCESSING, &pp, &device);
    if (FAILED(hr)) {
        hr = d3d->CreateDevice(D3DADAPTER_DEFAULT, D3DDEVTYPE_REF, hwnd,
            D3DCREATE_SOFTWARE_VERTEXPROCESSING, &pp, &device);
    }

    bool ok = false;
    if (SUCCEEDED(hr) && device) {
        void** vtable = *reinterpret_cast<void***>(device);
        *reset = vtable[16];
        *endScene = vtable[42];
        ok = true;
        device->Release();
    }

    d3d->Release();
    DestroyWindow(hwnd);
    UnregisterClassA(wc.lpszClassName, wc.hInstance);
    return ok;
}
}

namespace D3D9Hook {
bool Install() {
    void* endScene = nullptr;
    void* reset = nullptr;
    if (!GetDeviceMethods(&endScene, &reset)) {
        Logger::Error("Falha ao localizar os métodos do Direct3D 9.");
        return false;
    }
    if (MH_Initialize() != MH_OK) {
        Logger::Error("MH_Initialize falhou.");
        return false;
    }
    if (MH_CreateHook(endScene, &HookedEndScene, reinterpret_cast<void**>(&g_originalEndScene)) != MH_OK ||
        MH_CreateHook(reset, &HookedReset, reinterpret_cast<void**>(&g_originalReset)) != MH_OK) {
        Logger::Error("Falha ao criar hooks Direct3D 9.");
        MH_Uninitialize();
        return false;
    }
    if (MH_EnableHook(MH_ALL_HOOKS) != MH_OK) {
        Logger::Error("Falha ao habilitar hooks Direct3D 9.");
        MH_Uninitialize();
        return false;
    }
    Logger::Info("Hooks Direct3D 9 instalados.");
    return true;
}

void Remove() {
    MH_DisableHook(MH_ALL_HOOKS);
    MH_Uninitialize();
    if (g_initialized.load()) {
        ChatOverlay::Shutdown();
        if (g_originalWndProc && g_gameWindow) {
            SetWindowLongPtr(g_gameWindow, GWLP_WNDPROC, reinterpret_cast<LONG_PTR>(g_originalWndProc));
        }
        ImGui_ImplDX9_Shutdown();
        ImGui_ImplWin32_Shutdown();
        ImGui::DestroyContext();
        g_initialized.store(false);
    }
}
}
