#pragma once
#include <string>
#include <vector>
namespace ChatNetwork {
struct Bubble { unsigned long long sim; std::string text; };
struct Player { unsigned long long sim; std::string name; };
void Start();
void Stop();
bool Send(const std::string& message);
std::vector<std::string> Drain();
std::vector<Bubble> DrainBubbles();
std::vector<Player> Players();
std::string Name();
bool Connected();
}
