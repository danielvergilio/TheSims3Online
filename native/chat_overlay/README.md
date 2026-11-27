<!-- project-agility-rule -->
Regra permanente: agir com agilidade, evitar overengineering, reutilizar o existente e validar de forma focada; aprofundar com REA/Ghidra apenas quando necessário. Consulte AGENTS.md e NRAAS-CONSULTA.md na raiz do projeto.

# TS3 Chat Overlay — protótipo ASI/ImGui

Prova de conceito de um chat visual dentro do The Sims 3, renderizado sobre DirectX 9 com Dear ImGui.

## O que ele faz

- abre automaticamente ao entrar no jogo;
- `Insert` mostra ou oculta a janela;
- campo de texto com envio por Enter ou botão;
- histórico com rolagem;
- mensagens fake automáticas;
- bloqueia teclado e mouse do jogo enquanto o ImGui está usando o input;
- não usa `Sims3.UI`, `UILayout`, DLLs do TS3 ou `.package`;
- não usa rede: tudo é local.

## Requisitos

1. Windows.
2. Visual Studio 2022 com **Desenvolvimento para desktop com C++**.
3. CMake disponível no terminal.
4. Git disponível no terminal.
5. Um ASI Loader já funcionando no `The Sims 3\Game\Bin`.
6. Compilação obrigatoriamente **Win32/x86**.

As dependências Dear ImGui e MinHook são baixadas automaticamente pelo CMake durante a primeira compilação.

## Compilar

Abra PowerShell na raiz e execute:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\Build-Win32.ps1
```

Saída:

```text
dist\TS3ChatOverlay.asi
```

## Instalar

Exemplo Steam:

```powershell
.\scripts\Install.ps1 -GameBin "C:\Program Files (x86)\Steam\steamapps\common\The Sims 3\Game\Bin"
```

Ou copie manualmente:

```text
dist\TS3ChatOverlay.asi
```

para:

```text
The Sims 3\Game\Bin
```

## Testar

1. Inicie o TS3.
2. Carregue um mundo.
3. A janela deve aparecer no canto superior esquerdo.
4. Pressione `Insert` para ocultar/mostrar.
5. Digite uma mensagem e pressione Enter.

## Diagnóstico

O plugin cria:

```text
Game\Bin\TS3ChatOverlay.log
```

Se não aparecer janela:

- se não existir log, o ASI Loader não carregou o plugin;
- se o log parar antes de “Hooks Direct3D 9 instalados”, o hook falhou;
- se chegar a “ImGui inicializado dentro do TS3”, o overlay está sendo renderizado e o problema tende a ser gráfico/conflito.

## Compatibilidade

- destinado ao executável DirectX 9 de 32 bits do TS3;
- pode conflitar com outros plugins que substituem o `WndProc` ou fazem hook no mesmo `EndScene`;
- DXVK pode alterar o comportamento do hook; teste inicialmente sem ele caso a janela não apareça.

## Segurança do protótipo

O projeto não modifica saves, Sims ou memória de gameplay. Ele apenas intercepta o frame de renderização e o input da janela para exibir o chat local.
