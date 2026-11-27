#pragma once
#include <string>

namespace Logger {
void Initialize();
void Shutdown();
void Info(const std::string& message);
void Error(const std::string& message);
}
