# Contribuindo

O runtime atual roda em **Windows nativo, PowerShell, Steam TS3W 1.67 x86**. Pessoas com EA App ou outra edição podem contribuir com pesquisa e portabilidade; veja [GUIA-RE-ENGINE.md](GUIA-RE-ENGINE.md). Antes de propor uma mudança, leia [README.md](README.md), [AGENTS.md](AGENTS.md), [SETUP-E-BUILD.md](SETUP-E-BUILD.md) e [GUIA-IA-CONTRIBUIDOR.md](GUIA-IA-CONTRIBUIDOR.md). Diga exatamente qual build, caminho de execução e versão do protocolo você testou. Resultados de harness Node/C# não substituem jogo real. O mantenedor escolheu publicar sem licença de código por enquanto; veja a nota no README antes de reutilizar ou redistribuir.

## Ambiente e dependências locais

- Node.js com suporte a `fetch`, `crypto.randomUUID` e `fs.cpSync` (Node 18+); scripts usam módulos nativos, sem `npm install` geral.
- Visual Studio 2022 Build Tools com compilador C++ x86 para as ASIs, e .NET Framework 4.x `csc.exe` para o mod C#.
- Sua própria instalação Steam `1.67.2.024037`, `Code:0.Steam-0.0.32`, `TS3W.exe`, com loader ASI compatível; `s3pe`/s3pi para empacotar o mod.
- DLLs EA **extraídas localmente do jogo** em `artifacts/simcore/`, `artifacts/scripts/` e `artifacts/gameplay/` por `node .\tools\extract-game-references.js`; esse comando verifica os hashes da Steam suportada e prepara `artifacts/references/`.
- O hook S3MM usa uma versão fixa em `tools/prepare-s3mm-experiment.js`; seu builder exige um dump IL local em `artifacts/autoload-managed/`. O guia de setup traz os três comandos necessários. Não substitua por DLL ou dump de versão diferente sem verificar tokens, hashes e comportamento.
- O pacote `NoIntroMaxis.package` é um asset local separado, usado pelo empacotador atual. A distribuição e a forma de obtenção desse asset precisam ser resolvidas antes de uma build pública completa. Não inclua uma cópia de terceiros no Git por conveniência.

Copie `multiplayer.config.example.json` para `multiplayer.config.json` e ajuste os caminhos locais. Este arquivo de configuração fica ignorado. O valor `server.worldDirectory` deve apontar para **um save baseline específico** seu; ele não está no Git. Use somente cópias descartáveis para testar. `Nova-Partida-Multiplayer.cmd` inicia uma sessão nova; os outros atalhos tentam recuperar identidades existentes.

## Validação focada

Execute o teste relacionado à sua mudança. Exemplos que não iniciam o jogo:

```powershell
node .\tools\test-network-server.js
node .\tools\test-network-client.js
node .\tools\test-runtime-profile.js
node .\tools\test-game-version-policy.js
node .\tools\test-interaction-decisions.js
```

Quando as referências locais estiverem preparadas, `node .\tools\build-player-spawn-package.js --without-nointro --output artifacts\github-build\teste.package` compila a DLL, o empacotador e o package. A bridge usa `.\native\build_ring_bridge.cmd test`; para overlay, layout e S3MM, siga [SETUP-E-BUILD.md](SETUP-E-BUILD.md). Esses comandos escrevem em `artifacts/`, não no Git. Não execute os scripts antigos `install-v*` ou `deploy-bridge-v*` para testar uma mudança atual.

Antes de enviar código:

```powershell
git status --short
git diff --check
git diff
```

Como o diretório inicial ainda não tem commit, use também `git ls-files --others --exclude-standard` e `node .\scripts\check-github-readiness.js` para conferir o que entraria no primeiro commit. Não coloque `artifacts/`, `.sims3`, DLLs EA, ASIs, executáveis, logs, dumps ou tokens em pull requests. A única exceção binária candidata é o package do mod **sem NoIntro** em `release/`, cujo hash consta no manifesto. Relate um teste de jogo apenas com cópia descartável do save, versão exata, ações reproduzíveis e o que foi efetivamente observado. Redija IDs de sessão, credenciais e informações pessoais dos logs.

## Como escolher uma tarefa

O trabalho principal pendente é capturar e restaurar estado vivo de forma consistente para entrada tardia sem `SaveGame` e sem cancelar toda interação em curso. Veja [RETOMAR-ESTADO-VIVO.md](RETOMAR-ESTADO-VIVO.md). Tarefas menores: reproduzir o build a partir de instalação própria, validar `/2` em dois PCs, testar caminhos restantes de UI/Compra/Construção, melhorar transporte protegido antes de internet pública e documentar limites de conteúdo. Não amplie o suporte para EA App 1.69 alterando só a checagem de versão; a bridge nativa depende da build Steam analisada.

Para investigações de API TS3, consulte primeiro [NRAAS-CONSULTA.md](NRAAS-CONSULTA.md). NRaas é referência de código, não prova do comportamento desta build. Registre versão, arquivo/método, evidência estática ou runtime e o limite da conclusão.
