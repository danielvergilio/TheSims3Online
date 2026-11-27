# Preparar, compilar e iniciar o multiplayer

Este guia é para uma IA trabalhando com uma pessoa que possui **sua própria instalação** do The Sims 3. Execute comandos na raiz deste repositório, em Windows/PowerShell. A edição Steam `TS3W.exe` 1.67.2.024037 é a única que a bridge atual aceita. Quem tem EA App/1.69 ou outra edição pode contribuir com a investigação descrita no fim; não deve contornar a checagem de versão para iniciar o multiplayer.

## 1. Conferir o estado antes de atualizar

```powershell
git status --short
```

Depois que o repositório existir no GitHub, atualize sua cópia com `git pull` apenas quando souber como preservar alterações locais. Leia [AGENTS.md](AGENTS.md) e [GUIA-IA-CONTRIBUIDOR.md](GUIA-IA-CONTRIBUIDOR.md). Feche todas as instâncias `TS3W.exe` antes de instalar novos binários. Nunca teste sobre o único exemplar de um save pessoal.

Copie `multiplayer.config.example.json` para `multiplayer.config.json`:

```powershell
Copy-Item .\multiplayer.config.example.json .\multiplayer.config.json
```

Ajuste `gameExecutable`, `documents`, `serverUrl`, `room` e **`server.worldDirectory`**. Este último aponta para uma pasta `.sims3` baseline específica com pelo menos dois lotes residenciais disponíveis. O arquivo de configuração e o save ficam fora do Git. Para teste no mesmo PC, mantenha `serverUrl` e `server.bind` em `127.0.0.1`.

## 2. Extrair as DLLs do próprio jogo

Pré-requisitos: instalação suportada, s3pe/s3pi em `C:\Program Files\s3pe` (ou `TS3_S3PE_DIR` apontando para sua pasta), e compilador `C:\Windows\Microsoft.NET\Framework\v4.0.30319\csc.exe`. Os packages `simcore.package`, `scripts.package` e `gameplay.package` devem estar ao lado do `TS3W.exe` configurado.

```powershell
node .\tools\inventory-game-edition.js --exe "C:\caminho\para\The Sims 3\Game\Bin\TS3W.exe"
node .\tools\extract-game-references.js
```

O primeiro comando é somente leitura e mostra versão e hashes do executável e dos três packages. O segundo exige os hashes exatos da build Steam suportada, abre os packages em modo leitura, extrai dez recursos `S3SA` para `artifacts/simcore/`, `artifacts/scripts/` e `artifacts/gameplay/`, confere arquivos já existentes byte a byte e cria nomes legíveis em `artifacts/references/`. Ele não escreve na instalação do jogo. Se falhar por build/hash diferente, **pare**: não misture DLLs de outra edição nem altere `game-version-policy.js` apenas para passar no teste. Os IDs e hashes esperados estão em [INVESTIGACAO.md](INVESTIGACAO.md). As DLLs extraídas permanecem locais; o [acordo da EA](https://www.ea.com/legal/user-agreement) restringe sua redistribuição.

## 3. Compilar a DLL e montar o `.package`

O comando abaixo compila `probe/*.cs` contra as DLLs extraídas, recompila o empacotador a partir de `tools/create-probe-package.cs` e monta script/XML/NameMap. Esse é o caminho reproduzível por um clone sem o asset opcional NoIntroMaxis:

```powershell
node .\tools\build-player-spawn-package.js --without-nointro
Get-FileHash .\artifacts\TS3MultiplayerObservation-v35.package -Algorithm SHA256
```

Saídas: `artifacts/TS3MultiplayerObservation.dll`, `artifacts/create-probe-package.exe` e `artifacts/TS3MultiplayerObservation-v35.package`. Uma versão anterior do package é preservada como `.bak` em `artifacts/`. O comando sem `--without-nointro` adiciona 14 recursos de vídeo a partir do asset local revisado `probe/resources/NoIntroMaxis.package`, que não acompanha o Git. Essa alteração cosmética é opcional para compilar o mod.

```powershell
node .\tools\build-player-spawn-package.js
```

O [package compilado de referência](release/README.md) é **sem NoIntro**; um novo build pode ter SHA diferente por identidade/timestamp do compilador. Não apresente um teste histórico de um build como teste de outro. Se quiser verificar a compilação sem substituir o package ativo local, use `--output artifacts\github-build\teste.package` com `--without-nointro`. O package de `release/` pode ser copiado para `artifacts/TS3MultiplayerObservation-v35.package` quando o objetivo for usar aquele snapshot, sem reconstruí-lo.

## 4. Compilar os demais componentes

A bridge nativa e o organizador das duas janelas usam Visual Studio 2022 Build Tools com compilador x86 e os scripts `.cmd` atuais:

```powershell
.\native\build_ring_bridge.cmd test
.\native\build_window_layout.cmd
```

Resultados: `artifacts/native/TS3RingBridge.asi` e `artifacts/native/TS3WindowLayout.exe`. Os scripts presumem Build Tools no caminho padrão; confira `vcvarsall.bat` se sua instalação do Visual Studio estiver em outro local. O jogo precisa de um **ASI loader compatível** já instalado em `Game/Bin`; este repositório não fornece um loader.

Para o overlay, use CMake com gerador Win32. A primeira configuração baixa as versões fixadas de Dear ImGui e MinHook no diretório de build:

```powershell
cmake -S .\native\chat_overlay -B .\artifacts\native\chat-overlay-build -A Win32
cmake --build .\artifacts\native\chat-overlay-build --config Release
Copy-Item .\artifacts\native\chat-overlay-build\Release\TS3ChatOverlay.asi .\artifacts\native\TS3ChatOverlay-real.asi
```

O hook S3MM de interações também é necessário para a sessão atual. Use a release upstream fixada, gere o IL da **mesma DLL EA local** e compile o observer. Configure `TS3_INVENTORY_ILDASM` com o caminho do seu `ildasm.exe` se não estiver no `PATH`:

```powershell
node .\tools\prepare-s3mm-experiment.js --fetch-release
node .\scripts\managed-flow-inspect.js dump artifacts\references\Sims3GameplaySystems.dll all
node .\tools\build-s3mm-interaction-observer.js
```

O dump IL pode ultrapassar 200 MB e fica em `artifacts/`. O builder confere o método e token esperados; falha em outra build é informação de portabilidade, não convite para remover a verificação. O launcher instala o S3MM e o observer a partir dos artefatos preparados, com verificação de hash e recibo. Leia `tools/manage-s3mm-interaction-observer.js` antes de alterar uma instalação existente.

## 5. Iniciar duas instâncias no mesmo PC

Depois de compilar/preparar os componentes e fechar o jogo, execute **uma vez**:

```powershell
.\Nova-Partida-Multiplayer.cmd
```

O launcher valida a versão, instala ou atualiza bridge/overlay se necessário, verifica S3MM, inicia o servidor local caso ainda não esteja rodando, cria duas identidades/caches e dois diretórios temporários de Documentos, baixa a mesma cópia do baseline para cada um e abre o segundo `TS3W.exe` cerca de 20 segundos após o primeiro. Os dois processos usam o transporte `/2`; não há pasta compartilhada de jogo nem papéis de host/guest. O package é copiado **somente para os perfis temporários**. A instalação nativa escreve as ASIs em `Game/Bin` e pode exigir permissão do Windows; backups/recibos ficam em `artifacts/`.

Para voltar à sala existente, use `Iniciar-TS3-Multiplayer.cmd`. Para manter um jogador aberto e reconectar apenas o segundo depois de sua instância encerrar, use `Reconectar-Jogador-2.cmd`. `Iniciar-TS3-Online.cmd` abre um único cliente; em máquinas separadas, inicie `Iniciar-Servidor-Multiplayer.cmd` no computador do servidor e configure `serverUrl` dos clientes. O padrão é loopback; não exponha os canais de eventos/chat à internet pública sem proteção de transporte.

O save baseline nunca deve ser salvo durante a sessão. O mod bloqueia salvar pela UI, Compra/Construção, Editar Cidade e controles que divergiriam entre clientes. Ao fechar uma instância, seu perfil temporário é descartado e o log é arquivado no cache local. Veja [README.md](README.md) para o fluxo e [SINCRONIZACAO-E-RECUPERACAO.md](SINCRONIZACAO-E-RECUPERACAO.md) para limites de reconexão.

## Outras edições: caminho de contribuição

Para EA App/1.69 ou qualquer build ainda não suportada, comece pelo **inventário somente leitura** com o executável daquela edição e registre versão, hashes e diretórios dos packages. Compare os recursos S3SA e APIs gerenciadas com a Steam suportada, depois as assinaturas/hook sites nativos da bridge e do S3MM. A política definida é a última versão de cada edição suportada, com build permitida por canal; o suporte técnico ainda não foi portado. Não reutilize endereços da Steam, não misture DLLs entre canais e não declare compatibilidade após mudar só uma constante. O procedimento de investigação está em [GUIA-RE-ENGINE.md](GUIA-RE-ENGINE.md).

Se quiser extrair as DLLs dessa edição **para pesquisa**, configure `TS3_S3PE_DIR` e execute o comando abaixo com o executável dessa instalação. O script lê todos os `S3SA` dos três packages e guarda os arquivos por ID em `artifacts/editions/<SHA-256 do executável>/`, junto com `inventory.json`. Ele não copia essas DLLs para `artifacts/references/`, não compila o mod para essa edição e não altera a instalação.

```powershell
node .\tools\extract-edition-assemblies.js --exe "C:\caminho\Game\Bin\TS3.exe"
```

Use `TS3W.exe` se esse for o nome na sua edição. O script pressupõe que `skuversion.txt` e os três packages estejam em `Game/Bin`; se o layout for diferente, documente-o antes de adaptar o extrator. Identifique cada assembly por metadata/MVID com REA ou outra ferramenta .NET; o nome hexadecimal é o Instance ID, não um nome de DLL intercambiável. Para fazê-las compilar no projeto, primeiro porte as APIs e hooks da sua build e crie uma política de versão testada para o canal correspondente.
