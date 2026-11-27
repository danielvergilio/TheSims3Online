<!-- project-agility-rule -->
Permanent rule: act quickly, avoid overengineering, reuse what exists and validate in a focused way; deepen with REA/Ghidra only when necessary. See AGENTS.md and NRAAS-REFERENCE.md in the project root.

# Dependencies

This component downloads these dependencies during a clean CMake build:

- Dear ImGui — MIT License
- MinHook — 2-clause BSD License

Their source trees are not committed here. CMake FetchContent downloads the pinned versions in `CMakeLists.txt`. The prebuilt overlay in `release/` incorporates their code, so the full ImGui and MinHook license notices are included alongside it.
