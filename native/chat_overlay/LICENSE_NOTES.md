<!-- project-agility-rule -->
Regra permanente: agir com agilidade, evitar overengineering, reutilizar o existente e validar de forma focada; aprofundar com REA/Ghidra apenas quando necessário. Consulte AGENTS.md e NRAAS-CONSULTA.md na raiz do projeto.

# Dependências

Este projeto baixa, durante a compilação:

- Dear ImGui — MIT License
- MinHook — 2-clause BSD License

Os códigos dessas bibliotecas não são incluídos neste ZIP; CMake FetchContent baixa as versões fixadas no CMakeLists.txt.
