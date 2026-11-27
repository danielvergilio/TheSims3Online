#include "chat_overlay.h"
#include "chat_network.h"
#include "logger.h"
#include "imgui.h"
#include <algorithm>
#include <chrono>
#include <cstdint>
#include <cstring>
#include <string>
#include <vector>

namespace {
struct Message {
    std::string author;
    std::string text;
};

bool g_visible = true;
bool g_focusInput = false;
bool g_scrollToBottom = true;
char g_input[256]{};
std::vector<Message> g_messages;
volatile unsigned char* g_bubbleView = nullptr;
ULONGLONG g_nextRingScan = 0;
std::string g_bubbleText;
LONG g_bubbleSequence = 0;
std::chrono::steady_clock::time_point g_bubbleUntil;

volatile unsigned char* FindBubbleView() {
    SYSTEM_INFO info{}; GetSystemInfo(&info);
    uintptr_t at = reinterpret_cast<uintptr_t>(info.lpMinimumApplicationAddress);
    const uintptr_t end = reinterpret_cast<uintptr_t>(info.lpMaximumApplicationAddress);
    MEMORY_BASIC_INFORMATION block{};
    while (at < end && VirtualQuery(reinterpret_cast<void*>(at), &block, sizeof(block)) == sizeof(block)) {
        const uintptr_t next = reinterpret_cast<uintptr_t>(block.BaseAddress) + block.RegionSize;
        if (next <= at) break;
        if (block.State == MEM_COMMIT && block.Type == MEM_PRIVATE && block.RegionSize >= 8 * 1024 * 1024 &&
            (block.Protect == PAGE_READWRITE || block.Protect == PAGE_EXECUTE_READWRITE)) {
            __try {
                volatile unsigned char* p = reinterpret_cast<volatile unsigned char*>(block.BaseAddress);
                for (size_t i = 0; i + 155888 <= block.RegionSize; i += 4) {
                    if (p[i]=='T' && p[i+1]=='S' && p[i+2]=='3' && p[i+3]=='N' && p[i+4]=='E' && p[i+5]=='T' &&
                        p[i+6]=='R' && p[i+7]=='I' && p[i+8]=='N' && p[i+9]=='G' && p[i+10]=='V' && p[i+11]=='0' &&
                        p[i+12]=='0' && p[i+13]=='2' && p[i+14]=='!' && p[i+15]=='!') return p+i+8336;
                }
            } __except (EXCEPTION_EXECUTE_HANDLER) { }
        }
        at = next;
    }
    return nullptr;
}
void UpdateBubbles() {
    if (!g_bubbleView && GetTickCount64() >= g_nextRingScan) { g_nextRingScan = GetTickCount64() + 1000; g_bubbleView = FindBubbleView(); }
    for (const auto& bubble : ChatNetwork::DrainBubbles()) {
        if (!g_bubbleView) continue;
        g_bubbleText = bubble.text;
        g_bubbleUntil = std::chrono::steady_clock::now() + std::chrono::seconds(8);
        *reinterpret_cast<volatile unsigned long long*>(g_bubbleView + 8) = bubble.sim;
        InterlockedExchange(reinterpret_cast<volatile LONG*>(g_bubbleView + 20), 0);
        g_bubbleSequence = InterlockedIncrement(reinterpret_cast<volatile LONG*>(g_bubbleView + 4));
    }
    if (!g_bubbleView || g_bubbleText.empty() || std::chrono::steady_clock::now() >= g_bubbleUntil ||
        *reinterpret_cast<volatile LONG*>(g_bubbleView + 16) != g_bubbleSequence ||
        !*reinterpret_cast<volatile LONG*>(g_bubbleView + 20)) return;
    const float x = *reinterpret_cast<volatile float*>(g_bubbleView + 24);
    const float y = *reinterpret_cast<volatile float*>(g_bubbleView + 28);
    const ImVec2 size = ImGui::CalcTextSize(g_bubbleText.c_str(), nullptr, false, 260.0f);
    const ImVec2 p(x - size.x * 0.5f, y - size.y - 12.0f);
    ImDrawList* draw = ImGui::GetForegroundDrawList();
    draw->AddRectFilled(ImVec2(p.x - 6, p.y - 4), ImVec2(p.x + size.x + 6, p.y + size.y + 4), IM_COL32(15, 15, 15, 220), 5.0f);
    draw->AddText(ImGui::GetFont(), ImGui::GetFontSize(), p, IM_COL32_WHITE, g_bubbleText.c_str(), nullptr, 260.0f);
}

void DrawPlayerNames() {
    if (!g_bubbleView) return;
    volatile unsigned char* header = g_bubbleView + (155680 - 8336);
    if (*reinterpret_cast<volatile unsigned long*>(header) != 0x314c504d) return;
    const LONG sequence = *reinterpret_cast<volatile LONG*>(header + 4);
    if (sequence & 1) return;
    const LONG count = *reinterpret_cast<volatile LONG*>(header + 8);
    if (count < 0 || count > 8) return;
    struct Anchor { unsigned long long sim; float x, y; bool visible; } anchors[8]{};
    for (LONG i = 0; i < count; ++i) {
        volatile unsigned char* item = header + 16 + i * 24;
        anchors[i] = {*reinterpret_cast<volatile unsigned long long*>(item),
                      *reinterpret_cast<volatile float*>(item + 8), *reinterpret_cast<volatile float*>(item + 12),
                      *reinterpret_cast<volatile LONG*>(item + 16) != 0};
    }
    MemoryBarrier();
    if (*reinterpret_cast<volatile LONG*>(header + 4) != sequence) return;
    const auto players = ChatNetwork::Players();
    ImDrawList* draw = ImGui::GetForegroundDrawList();
    for (LONG i = 0; i < count; ++i) {
        const auto& anchor = anchors[i];
        if (!anchor.visible) continue;
        const auto player = std::find_if(players.begin(), players.end(), [&](const ChatNetwork::Player& item) { return item.sim == anchor.sim; });
        const std::string name = player == players.end() ? "Jogador " + std::to_string(anchor.sim - 0x5453335000000000ULL) : player->name;
        const ImVec2 size = ImGui::CalcTextSize(name.c_str());
        // Chat grows upward from the head; the permanent name stays below it.
        const ImVec2 p(anchor.x - size.x * 0.5f, anchor.y + 6.0f);
        draw->AddRectFilled(ImVec2(p.x - 5, p.y - 3), ImVec2(p.x + size.x + 5, p.y + size.y + 3), IM_COL32(12, 24, 34, 205), 4.0f);
        draw->AddText(p, IM_COL32(164, 224, 255, 255), name.c_str());
    }
}

void AddMessage(const std::string& author, const std::string& text) {
    g_messages.push_back({author, text});
    if (g_messages.size() > 200) {
        g_messages.erase(g_messages.begin(), g_messages.begin() + 50);
    }
    g_scrollToBottom = true;
}

void SendInput() {
    std::string text(g_input);
    const auto first = text.find_first_not_of(" \t\r\n");
    const auto last = text.find_last_not_of(" \t\r\n");
    if (first == std::string::npos) return;
    text = text.substr(first, last - first + 1);
    if (!ChatNetwork::Send(text)) { AddMessage("Sistema", "Chat desconectado ou fila cheia; mensagem nao enviada."); return; }
    std::memset(g_input, 0, sizeof(g_input));
    g_focusInput = true;
}

}

namespace ChatOverlay {
void Initialize(HWND) {
    g_messages.clear();
    ChatNetwork::Start();
    AddMessage("Sistema", "Conectando ao chat...");
    AddMessage("Sistema", "Pressione Insert para mostrar ou ocultar.");
    Logger::Info("ChatOverlay inicializado.");
}

void Shutdown() {
    ChatNetwork::Stop();
    g_bubbleView = nullptr;
    g_messages.clear();
    Logger::Info("ChatOverlay encerrado.");
}

void Toggle() {
    g_visible = !g_visible;
    if (g_visible) g_focusInput = true;
}

bool IsVisible() { return g_visible; }

bool WantsMouseInput() {
    if (!g_visible || ImGui::GetCurrentContext() == nullptr) return false;
    return ImGui::GetIO().WantCaptureMouse;
}

bool WantsKeyboardInput() {
    if (!g_visible || ImGui::GetCurrentContext() == nullptr) return false;
    const ImGuiIO& io = ImGui::GetIO();
    return io.WantCaptureKeyboard || io.WantTextInput;
}

void Render() {
    for (const auto& line : ChatNetwork::Drain()) AddMessage("", line);
    UpdateBubbles();
    DrawPlayerNames();
    if (!g_visible) return;

    ImGui::SetNextWindowSize(ImVec2(430.0f, 300.0f), ImGuiCond_FirstUseEver);
    ImGui::SetNextWindowPos(ImVec2(22.0f, 80.0f), ImGuiCond_FirstUseEver);

    const ImGuiWindowFlags flags = ImGuiWindowFlags_NoCollapse;
    if (!ImGui::Begin("TS3 Multiplayer Chat", &g_visible, flags)) {
        ImGui::End();
        return;
    }

    const std::string name = ChatNetwork::Name();
    ImGui::TextDisabled("%s | %s", name.empty() ? "Conectando" : name.c_str(), ChatNetwork::Connected() ? "conectado" : "desconectado");
    ImGui::Separator();

    const float footer = ImGui::GetFrameHeightWithSpacing() + 8.0f;
    if (ImGui::BeginChild("ChatHistory", ImVec2(0, -footer), true, ImGuiWindowFlags_HorizontalScrollbar)) {
        for (const Message& message : g_messages) {
            if (message.author == "Sistema") {
                ImGui::PushStyleColor(ImGuiCol_Text, ImVec4(0.65f, 0.78f, 1.0f, 1.0f));
            }
            if (message.author.empty()) ImGui::TextWrapped("%s", message.text.c_str());
            else ImGui::TextWrapped("%s: %s", message.author.c_str(), message.text.c_str());
            if (message.author == "Sistema") ImGui::PopStyleColor();
        }
        if (g_scrollToBottom) {
            ImGui::SetScrollHereY(1.0f);
            g_scrollToBottom = false;
        }
    }
    ImGui::EndChild();

    ImGui::SetNextItemWidth(-82.0f);
    if (g_focusInput) {
        ImGui::SetKeyboardFocusHere();
        g_focusInput = false;
    }
    const bool enter = ImGui::InputText(
        "##message",
        g_input,
        sizeof(g_input),
        ImGuiInputTextFlags_EnterReturnsTrue
    );
    ImGui::SameLine();
    const bool clicked = ImGui::Button("Enviar", ImVec2(72.0f, 0.0f));
    if (enter || clicked) SendInput();

    ImGui::End();
}
}
