<!-- project-agility-rule -->
Regra permanente: agir com agilidade, evitar overengineering, reutilizar o existente e validar de forma focada; aprofundar com REA/Ghidra apenas quando necessário. Consulte AGENTS.md e NRAAS-CONSULTA.md na raiz do projeto.

# Investigação inicial: The Sims 3 multiplayer

Guia completo da inicialização direta, comandos, integração e evidências: [ABRIR-DIRETO-NO-SAVE.md](ABRIR-DIRETO-NO-SAVE.md).

Catálogo posterior de argumentos: [ARGUMENTOS-TS3W.md](ARGUMENTOS-TS3W.md), com 239 nomes recuperados do EXE/assemblies, 24 famílias indexadas, evidências por endereço/token e cobertura gerenciada 10/10. A cobertura nativa permanece explicitamente parcial.

Aplicação ao mod: [OPCOES-MULTIPLAYER.md](OPCOES-MULTIPLAYER.md). A inicialização compartilhada agora inclui `-disablestoryprogression`; ambos os perfis já estavam com progressão da história e envelhecimento em `0`. A opção evita a ativação inicial e não bloqueia chamadas posteriores a `StoryProgressionService.SetMode`.

## Abrir diretamente no save — 30/10/2026

O caminho embutido foi localizado no IL de `Sims3.Gameplay.MainMenuState.Startup()` (MethodDef `0x06009075`): lê `CommandLine.FindSwitch("worldFile")`; para nomes terminados em `.sims3`, obtém os metadados, chama `TransitionToGameStateToInWorld(..., force: true)` e remove a tela inicial sem criar o layout `GameEntryMainMenu`.

Comando validado em execução limpa:

```text
TS3W.exe -w -worldFile:"Sunset Valley.sims3"
```

O nome é a pasta do save dentro de `Documents/Electronic Arts/The Sims 3/Saves`, incluindo `.sims3`, e não o identificador do arquivo `.nhd`. A inicialização de recursos do motor continua necessária. Menu, seleção de save e confirmação de login são dispensados.

REA/Frida no PID 21040 observou `GameUtils_TransitionToLoadWorldImpl` em VA `0xEC1180` com esse nome e a rotina nativa de carga `0xAB14B0` retornando `1`; depois a interface Live, a casa e a família Andrews apareceram sem ação de entrada. Evidência completa em `artifacts/autoload-worldfile-proof.json`; IL e referências em `scripts/managed-flow-findings.md`.

O launcher `tools/start-two-games.js` e o teste de uma instância `scripts/start-one-autoload-test.js` usam a opção nativa por meio de `tools/game-startup.js`. O launcher deixou de injetar `TS3AutoLoadHook.dll`; a variável legada de autoload do pacote não é enviada ao jogo. Repetição concluída no PID 8772: casa, família e controles Live visíveis sem cliques, sem Frida e sem DLL de autoload. As duas execuções foram encerradas ao finalizar a validação. A inicialização simultânea das duas instâncias não foi repetida nesta investigação.

Correção histórica: a tabela nativa contém pares `(função, nome)`. `0x742A50` é **SaveGame** e `0x743680` é **SaveWorld**; as tentativas antigas usando esses endereços como Create/LoadGame eram inválidas. As entradas corretas são `0x743050` e `0x742AC0`, mas a inicialização completa deve usar o caminho `worldFile`, que também prepara os estados gerenciados e a interface. O experimento `native/autoload_transition_hook.cpp` não faz parte do launcher final: carregar só o estado nativo antecipadamente deixa a interface na tela inicial.

## Alvo e método

- Alvo: `C:\Program Files (x86)\Steam\steamapps\common\The Sims 3\Game\Bin\TS3W.exe`.
- SHA-256: `10b2423e2368e161774462b0ef1960231ad0af298d564a7bb6a6e78c5e880609`.
- PE x86; base preferida `0x400000`. Os endereços abaixo são virtuais do binário analisado, não endereços universais em execução. Confirmar módulo, RVA e hash antes de qualquer uso.
- REA 6.8.0 / Ghidra 12.1.4. O analisador `x86 Constant Reference Analyzer` foi desativado por estouro de memória; referências e funções podem estar incompletas. Não houve teste em execução.
- Evidências exportadas em `evidencias-rea.json`. A base Ghidra da sessão é temporária.

## Observações

O inventário inicial reconheceu 39.514 procedimentos e 24.142 strings definidas. A tabela PE contém imports de Winsock e WinINet; isso não prova que uma rotina seja executada nem que sincronize a simulação. Evidências: `ev_880ab63ae575e9e1557ac5d64cd04e74b2873238f23353a8ec1d67ee537b1a9a`, `ev_886ddc9dfef66e774c5ec518a9d555f05dc9491af0758216fe0c5e5283866afa`.

`FUN_00889460` referencia `SIGS/mpSocketManager` e a cria junto de componentes como `InternetSession` e `WebServices`. O construtor `FUN_005021a0` carrega `rasapi32.dll` e resolve funções RAS. A conexão com multiplayer de simulação permanece desconhecida. Evidências: `ev_a3fc0a361dc70ee5708c2c9eda0d2541d380641e57fa3de56311a7d982c59375`, `ev_708a378a61c0504252b67bdf0559b26d63083ec80d34c1781bda2d4e7acd3fd5`.

`FUN_00f6db70` chama `WSARecv` ou `WSARecvFrom` e trata o código 997 de operação pendente. No caminho de sucesso imediato chama `FUN_00f6db10`, que pode invocar uma função indireta armazenada no objeto. O destino do callback e seu contexto de execução ainda não foram identificados; os offsets inferidos pelo descompilador não são uma API validada. Evidências: `ev_819cf7d53c870cfacddfb188a8bca605ad3b7df5d033f757c2d2a0b0abc20aa9`, `ev_338ae8540b7d4b918b711f0aed453d6ff78d95e46c36edbdcdc6724db0befc38`.

`FUN_00f67690` chama `sendto` e, diante de `WSAEWOULDBLOCK`, recorre a `FUN_00f672b0`, que usa `select`. Seu chamador identificado `FUN_00f65130` contém `udp{unconnected}`, o que sugere uma interface LuaSocket. Não há evidência de que esse caminho seja o protocolo de simulação ou uma interface adequada para nosso mod. Evidências: `ev_730ab1ce6c8b2af79639d48db4a934839f6bef2e236edd66399a48b092c8dbc0`, `ev_f11e9ee10cea74ffd8825d5317b44ae5548297b82923a6717e8b0fb5e0a32509`, `ev_498d9769be6ad7bcee30ce994d3f77062050043aad48d691a5450dab96721073`.

`FUN_00f6f780` faz salto indireto por `DAT_0121d7c0`. Seu significado não está estabelecido; não classificá-la como relógio ou contador sem resolver o destino. Evidência: `ev_d9815642b98404f515dd932eef564d9c02dedd3989b1a79970f6a1b351dfaf83`.

Há strings de interface gerenciada para simulador, criação/remoção de objetos, tarefas e tick (`ScriptCore.Simulator::...`), além de `ScriptCore.PersistImports::Serializer_ReadFastFields`, `Serializer_WriteFastFields`, arrays primitivos e cálculo de offsets. Existem strings `Services/PersistReader` e `Services/PersistWriter`. Esses nomes são pistas para investigar a ponte entre scripts e código nativo; não comprovam que o formato de save seja seguro ou adequado como protocolo de rede. Evidências: `ev_fe8b790ce9ac44a18a03faa1a6de83df57c53da489de28c77746fa3c62cf4ab7`, `ev_a7d31ae32adb3784c626fec336464487f3f857f27c9fbef526251926d328155c`.

Em `0x1160f58`, uma sequência de palavras de 32 bits em little-endian associa aparentemente nomes da interface a endereços: `0x0076ccc0` próximo de `Simulator_GetTickCountImpl`. Em `0x108c0d4`, sequência semelhante associa aparentemente `0x00d82b80`, `0x00d82c20` e `0x00d82e40` a `Serializer_LookupFieldOffsets`, `Serializer_ReadFastFields` e `Serializer_WriteFastFields`. São candidatos de tabela, ainda não funções confirmadas: `resolve_containing_procedure` não encontrou funções nesses destinos. Evidências: `ev_b7f9f541ebb371499bbccb7a50ed431395b146e8f0d416aba9141c954887b09d`, `ev_b80ab8502b119530f742968ff98cd7b6fb56a05bcd87fd8fe70e1005864f4f04`, `ev_b2504f522b55f723fd63cc86ac0dca701dcd71ecb53f30117a29ef4c28595dbd`, `ev_3a60a937188fa9ee896247acd59e27f5204f8cf36f099953c7c0d0fc9e48536c`.

`FUN_0076b610` cria um `Services/Simulator/CommandDispatcher` após inicializar componentes do simulador; também consulta `GetCurrentThreadId` em um dos caminhos. Isso identifica um caminho de inicialização, não prova que essa função seja o loop nem estabelece uma thread segura para aplicar comandos. Evidência: `ev_ad8996b4d2f58546d7b7a37b23c49e941ee0ae7d07439b865eb1ab8d95b315e4`.

## Direção de trabalho

1. Inspecionar `gameplay.package`, `scripts.package` e `simcore.package` para localizar assemblies e identificar APIs gerenciadas reais, tipos de objetos, eventos e ciclo de vida, preservando os originais.
2. Validar as tabelas e os destinos candidatos no nível das instruções, sem confundir endereço virtual com offset de arquivo. Investigar o ponto de registro das chamadas internas.
3. Definir um experimento de leitura em jogo, com save de teste: identificação estável de um Sim, tick, posição e um evento de interação. Verificar thread, ciclo de vida e comportamento após carregar/trocar mundo.
4. Projetar transporte separado e protocolo versionado de comandos/snapshots; avaliar reaproveitamento das interfaces existentes somente após verificar compatibilidade e ciclo de vida. Dados de persistência não são automaticamente mensagens de rede.

Até agora não há serialização de estado de mundo validada, prova de sincronização entre instâncias ou código multiplayer implementado.

## Assemblies dos pacotes — 28/10/2026

Os recursos S3SA foram extraídos com a biblioteca local s3pi/s3pe, abrindo os pacotes em modo somente leitura. O decodificador do próprio s3pe gerou cópias PE/CLI; o REA leu seus metadados sem executar os assemblies do jogo. As cópias e os executáveis auxiliares são locais e estão ignorados pelo Git.

| Pacote | SHA-256 do pacote | Assembly | ID de instância S3SA | SHA-256 do assembly |
|---|---|---|---|---|
| scripts.package | `0b6c3cd5ef22ad03df1f33065bcbd4e20bd7f4f29d0a96b6b868f5588b7d0c87` | SimIFace | `C356DF69B70ADD42` | `f810e3c2e8bed69c70eb8467b0e579fac7e06034d6002acab845a03c309922e8` |
| scripts.package | mesmo hash acima | ScriptCore | `78CF6CF5304D0C4F` | `d819df03e3e6d28c5c79334f7a69d92cef80fe6a98411d1f98f21b6169677f68` |
| gameplay.package | `9c68db66d62816128b5281ea5dd09e65bb2d0ae4e45db37bf024bb69cbf1d4f0` | Sims3GameplaySystems | `03D6C8D903CE868C` | `1e323c53399b18cc1fadb1b4a737534904f5eefd97c4b75cdff31dbfe8bb9ac5` |
| gameplay.package | mesmo hash acima | Sims3GameplayObjects | `B9C90FDC6793BC0A` | `ac78fb17e0f63092948622d4e7f17423f1df69d6215f605a0e7732e24edae2e2` |
| gameplay.package | mesmo hash acima | UI | `F7C3ADE896D4E765` | `212c119ecb7e57d72e4340975fd2cc17e6a6c9ae06d4a4e6aa9a63bdfe90c1f5` |
| simcore.package | `cfec4dc8bf90a67a89437e3871bf20f1146330358a39b4a4f8e41f9b045d8575` | System.Xml | `6AC101133051BEF1` | `eb442502804c71c036a1fd6661e9ad18f9f6e4755f3b523a54ec0158dead66b5` |

Outros recursos: `Sims3StoreObjects`, `Sims3Metadata`, `System` e `mscorlib`. Foram extraídos 10 S3SA ao todo. Os nomes e hashes foram obtidos da inspeção de metadados das DLLs geradas; a verificação de assinatura não foi feita.

Em `SimIFace`, as declarações incluem `Simulator.TicksElapsed`, `GetProxy`, `GetTask`, `Sleep` e `Wake`; `ObjectGuid` tem valor `ulong`. `World` declara eventos de início/fim de carregamento, término do mundo, colocação, destruição e atualização de objeto em lote. `IEventQueue` declara `GetNextEvent` e callbacks. Isso demonstra que interfaces e assinaturas estão presentes, não prova sua thread, ordem ou estabilidade de IDs entre saves/instâncias. Evidência `ev_382a513e7d1e949ec1cb1106f5c50d2463fc8654bf2803284474c81702643697`.

Em `ScriptCore`, `Simulator_GetTickCountImpl`, `Simulator_GetTaskImpl` e `PersistImports.Serializer_*` têm declarações sem corpo CIL, enquanto wrappers gerenciados têm corpos. `PersistWriter` expõe `Begin`, `AddObject`, `WriteField` e `End`; `PersistReader` expõe `Load`, `ReadReference` e `ReadField`. São mecanismos de persistência, não protocolo multiplayer estabelecido. Evidência `ev_d0a110d054e2a2d48e687d8fc0ebdf6411836b95e22a6130c3ae3e5b7c1e7b54`.

`Sims3GameplaySystems` contém os tipos `Sims3.Gameplay.Actors.Sim`, `Sims3.Gameplay.CAS.SimDescription` e `Sims3.Gameplay.EventSystem.EventTracker`. O REA identificou esses tipos, mas a leitura de membros atingiu limite de representação de 64 MiB; campos e métodos não foram confirmados por essa consulta. Evidência `ev_adb2a419e638cb77a0039c9a48643b3ed1f5c40d028831639b47eca9623b276c`.

Foram encontrados dois projetos existentes fora deste workspace, sem alterações: `TS3BuildStateMVP` e `TS3ChatPrototype`. Segundo seus READMEs, o primeiro experimenta captura e reconstrução parcial de objetos em lote e o segundo é um chat local com mensagens simuladas. Os documentos não são prova de teste em jogo ou multiplayer concluído; o MVP de construção adverte que sua limpeza pode destruir dados e usa save descartável. Avaliar o código antes de qualquer integração ou execução.

## Eventos e sonda de observação

Para contornar o limite de representação do REA em `Sims3GameplaySystems.dll`, o `ildasm.exe` já presente no projeto NRaas foi usado para desmontar tipos individualmente em `artifacts/*.il`. Os arquivos IL são derivados da DLL com SHA-256 `1e323c53399b18cc1fadb1b4a737534904f5eefd97c4b75cdff31dbfe8bb9ac5` e ficam fora do Git.

O IL de `EventTracker` mostra `AddListener(EventTypeId, ProcessEventDelegate)` e variantes com filtro por `Sim` e objeto; `SendEvent(Event)` chama `ProcessEvent` quando há instância. O tipo `Event` possui propriedades `Id`, `Actor` e `TargetObject`. O enum declara, entre outros, `kEventSimSelected`, `kUserDirectedInteraction`, `kInteractionSuccess` e `kInteractionCanceled`. Os nomes não garantem cobertura de todas as interações nem equivalência entre intenção e resultado; é necessário observar o jogo.

O IL de `SimDescription` declara `mSimDescriptionId` de 64 bits e métodos de acesso a ID e `CreatedSim`; `Sim` referencia sua descrição e `InteractionQueue`. O código existente de `ObjectStateCapture` usa `ObjectId.Value`, `GetResourceKeyForClone`, posição e direção, mas exclui Sims e atribui IDs locais ao snapshot. A estabilidade e correspondência desses identificadores entre mundos e máquinas continuam desconhecidas.

`probe/Observation.cs` é uma primeira sonda de leitura: registra até 200 eventos por mundo, com tipo, `SimDescriptionId`, `ObjectId` e ID do alvo quando disponíveis. Ela remove listeners no encerramento do mundo e escreve um log local usando APIs Windows. Foi compilada em `artifacts/TS3MultiplayerObservation.dll` com referências extraídas da própria instalação, usando `node .\tools\build-probe.js`. A compilação e o formato PE/CLI x86 foram validados; carregamento, escrita do log, ordem dos callbacks e segurança de thread ainda não foram testados. A sonda não foi empacotada nem instalada, e não implementa rede nem sincronização.

## Direção atual: camada nativa, sem mod

O usuário definiu que a integração deve ser nativa: uma DLL x86 no processo `TS3W.exe` com transporte de rede próprio. O REA/Ghidra identifica candidatos e verifica os dados e o código; ele não transforma uma aplicação em multiplayer automaticamente. A injeção/carregamento, a lógica da DLL, o protocolo e o servidor precisam ser implementados e validados separadamente.

Fluxo proposto: `TS3W.exe + DLL nativa` → thread de rede com Winsock e protocolo próprio → servidor ou outro cliente. Os dados recebidos passam por uma fila; aplicar ações à simulação requer descobrir e validar um ponto apropriado de execução no jogo. Inicialmente, testar apenas handshake e ping; depois leitura de estado e, só após validação, uma ação de jogo. Endereços devem ser identificados por RVA/assinatura e SHA-256 do executável, não tratados como endereços absolutos universais.

Na pasta do jogo já existem `wininet.dll` (SHA-256 `c7277e832f6f07af64903a99ecebab2936260cbf55eda70787c5d7b2d5b9fe60`) e `TS3ChatOverlay.asi`. A primeira é PE com 1.334 exports, incluindo `XWSAStartup` e `XCreateSocket`, e importa `WS2_32.dll`; isso não prova que carregue arquivos ASI ou que forneça uma API adequada ao projeto. Evidências REA `ev_d06da2a21cce2e79ea54e0f6b90891b2da2a164f659625a7b1bb9f1a0abba229` e `ev_c8afc5bf0b4b51b04c2133d4b3e1e258da2ac36e8dfc056ca7250ebed12010a0`. Preservar esses arquivos. A observação estática do processo e de seu carregamento em runtime ainda não foi feita; o jogo não estava em execução na consulta de processos.

A sonda gerenciada anterior permanece como artefato de pesquisa e não é a solução escolhida. Não há DLL de rede nativa implementada, injeção testada nem conexão real comprovada até esta data.

## Entrada nativa para a rede — investigação REA

O REA confirmou que `TS3W.exe` x86 importa `WININET.dll` diretamente, com 19 funções de internet (evidência `ev_886ddc9dfef66e774c5ec518a9d555f05dc9491af0758216fe0c5e5283866afa`). O arquivo `wininet.dll` que já existe na pasta do jogo se identifica nos metadados como **Ultimate ASI Loader Win32 9.7.2**, de ThirteenAG. Existe também `TS3ChatOverlay.asi` x86; o código-fonte encontrado para o projeto de mesmo nome inicia uma thread nativa em `DllMain`, e há um log histórico relatando sua inicialização. São indícios fortes de uma via para carregar nossa DLL x86 com extensão `.asi`, preservando o loader existente. A resolução efetiva da DLL e o carregamento de uma nova biblioteca ainda precisam de confirmação em runtime; o log histórico não comprova o carregamento atual.

O carregamento é a porta de entrada, não uma implementação multiplayer. Uma DLL própria pode inicializar Winsock em uma thread de trabalho e trocar mensagens versionadas com um processo externo ou servidor. A partir daí, observar e aplicar eventos requer hooks e estruturas específicos já validados no jogo; não se deve manipular a simulação diretamente pela thread de rede.

O REA também encontrou um mecanismo interno de bibliotecas compartilhadas: `FUN_004f2800` carrega um caminho com `LoadLibraryW`, procura `EASharedLibraryStartupFunction` e libera a biblioteca durante essa verificação (`ev_472e685b1472816fd51fcaf84436033b882055bd6a6d1bf67e093ac4a3a7933c`). `FUN_004f2330` volta a carregá-la, invoca o export e processa `OnSharedLibraryLoad` (`ev_d126f0a771ff02b72e0c641eaa6950c93688b7fd2bc535016e8b7a0f3401898f`). A origem do caminho, a ABI e as condições de acionamento não foram validadas; esse mecanismo não deve ser usado como se fosse uma interface pública conhecida.

`FUN_00410890` chama `PeekMessageW`, `TranslateMessage` e `DispatchMessageW` (`ev_73f6acfa4cf740fdbb37f71d14e58385f6fb3496be9c4f63319d087a4a7613d0`), indicando um bombeamento de mensagens Windows. Não está provado que seja a thread de simulação ou um ponto seguro para executar comandos do jogo.

As evidências REA desta investigação foram exportadas em `evidencias-rea-rede-nativa.json`. Próxima prova: construir uma DLL x86 independente, carregá-la pelo mecanismo existente e verificar log de inicialização e handshake TCP em loopback; depois identificar e testar pontos de observação da simulação. Nenhum desses testes de runtime ou de sincronização foi concluído nesta investigação.

## Prova de carregamento e rede no jogo — 28/10/2026

Foi criada `native/network_probe.cpp`, compilada como `artifacts/native/TS3NetworkProbe.asi`. O REA confirmou PE 32 bits, arquitetura 386, imports `WS2_32.dll` e `KERNEL32.dll`, SHA-256 `9a0e3fa4452151c94121aa405a05ba3e4fe83a8f119b18817f69a8c47ba9b91d`, evidência `ev_0bf0bfe0ea1d482d6ee648a1da1ab808caa2c78153b95830ddece3da38b118e7`.

A DLL completou `TS3NET/1 HELLO` / `TS3NET/1 WELCOME` em TCP loopback primeiro com `LoadLibrary` num processo de teste e depois através de uma cópia isolada do Ultimate ASI Loader da instalação. Em seguida, foi instalada sem substituir nenhum arquivo com o mesmo nome e o teste iniciou `TS3W.exe`, PID 4920. Às 22:26:13, o log registrou `pid=4920 HANDSHAKE_OK servidor local respondeu`. A lista de módulos do processo confirmou `Game/Bin/WININET.dll` e `Game/Bin/TS3NetworkProbe.asi` carregados; o hash da sonda instalada coincide com o da compilação.

Isto confirma carregamento nativo e transporte TCP local nesse processo, não sincronização, manipulação do mundo, conectividade entre máquinas ou multiplayer. O código faz uma conexão única de teste e não reconecta. Instruções e teste reproduzível estão em `native/LEIA-ME.md`. A sonda permanece instalada no jogo e ele permaneceu aberto após o experimento.

## Observação nativa do candidato a tick — 28/10/2026

O REA confirmou instruções no endereço referenciado pela tabela para `Simulator_GetTickCountImpl`: `0x76ccc0` chama `0x7692b0`, que lê o global `0x11d4bbc`; então o código usa a entrada `+0x17c` da vtable do objeto retornado e a entrada `+0x2c` da vtable do objeto seguinte. Evidências `ev_a7d68a2bbe4c066e19fb09b2e806f5cbf1bd65244d1b675d4ba07e0e370e0d64`, `ev_2d6af3ca8cbc0b0e3cd78039164499d79163c4afa1a7ae601a0ff025e0524d6b` e `ev_16ad5340264902449717bfcfad51168d1d3abd3e2e69c6487e14cb985c7a2f74`. A associação com o nome depende da tabela inspecionada, não de símbolos originais.

Um observador externo x86 com `PROCESS_VM_READ`, sem chamada ao código ou escrita na memória do jogo, seguiu essa cadeia no processo 4920. A primeira entrada era `0xd7cfd0`, com bytes `8D 41 F8 C3` (retorna o ponteiro ECX menos 8); a segunda era `0xd71c20`. O REA decodificou o segundo destino como leituras de `[ECX+0xc20]` em EAX e `[ECX+0xc24]` em EDX, seguidas de retorno: `ev_d5c2f8122b895a42e23a24cfa7a521cce09c0332104aa8e47cfd2074882954ca`, `ev_8aca7e1a1262427dd7135e4205c6245179b696c94047604cb306bec0ade4341b` e `ev_0fd3dea62a57f70ec24d1df4c544ad79c483e1809a1900096c27f56d753162b8`.

Cinco leituras consecutivas do valor candidato de 64 bits retornaram zero. Não se confirmou que havia um mundo ativo, nem a relação com pausa, relógio ou reprodução da simulação. A leitura externa também não garante uma amostra atômica diante de mudanças concorrentes. O observador valida o hash do executável no disco e o caminho do processo, confere os bytes dos dois métodos antes de ler os campos e interrompe se o ponteiro global mudar. Não é um hook nem uma captura de eventos. Com um mundo de teste aberto e rodando, repetir `node .\native\inspect_simulator.js PID` e comparar com pausa e retomada. As evidências REA foram exportadas em `evidencias-rea-simulador.json`.

### Comparação em mundo carregado

No mesmo processo 4920, foi carregada a partida existente Sunset Valley / Andrews sem salvar. Em velocidade normal, leituras a aproximadamente um segundo deram `87, 117, 147, 178, 208`; com a simulação pausada deram `365, 365, 365, 365, 365`; após retomar deram `443, 473, 504, 534, 564`. A interface mostrou o indicador de pausa e depois velocidade normal. Isso apoia que o campo observado acompanha ticks da simulação e congela na pausa nessa execução; não demonstra comportamento em outras velocidades, transições de mundo ou múltiplos clientes, nem estabelece equivalência de ticks entre instâncias. A partida foi deixada pausada, sem salvar as alterações em memória.

### Telemetria TCP local

`native/test_telemetry.js` inicia receptor TCP local, ponte Node e observador externo x86 em modo somente leitura. A ponte transmite cinco amostras como JSON delimitado por linhas, com versão, sequência e valor decimal de 64 bits, e aguarda confirmação de cada uma. No processo 4920, foram recebidas cinco amostras `782` durante pausa; em velocidade normal, o servidor recebeu `916, 946, 976, 1006, 1037`, confirmando as cinco mensagens. Um PID inexistente terminou com erro e não gerou sucesso falso. A partida foi pausada após o teste, sem salvar.

Esta prova usa a leitura de memória em processo externo e TCP de loopback; não demonstra que a DLL envia dados da simulação, que dois PCs estejam conectados ou que estados sejam sincronizados. O protocolo é experimental e não tem autenticação ou reconexão.

### Telemetria nativa no processo do jogo

`native/game_telemetry.cpp` implementa uma DLL x86 que valida os bytes dos dois métodos encontrados pelo REA, lê o campo candidato sem chamar funções internas e envia cinco amostras ao receptor TCP de loopback, com confirmação de cada mensagem. `native/inject_telemetry.cpp` carrega a DLL no processo existente e invoca o export explícito de teste. O iniciador confere o SHA-256 do executável em disco e o injetor confere o caminho do processo; isso não comprova, isoladamente, os bytes da imagem já mapeada. A DLL recusa execução em um processo auxiliar diferente (retorno 10).

No processo 4920, em pausa, o receptor registrou cinco valores `1201`; em velocidade normal, registrou `1324, 1354, 1384, 1414, 1444`. O export retornou zero e o receptor confirmou as cinco mensagens nos dois testes. A DLL foi carregada por injeção em tempo de execução, não pela ASI instalada anteriormente, e permanece no processo até o jogo fechar. O teste de rede é local, sem autenticação nem sincronização; a amostra de 64 bits pode não ser atômica. A partida foi pausada após os testes e não foi salva.

### Conexão e reconexão local

Uma segunda DLL experimental, `TS3PersistentTelemetry.dll`, mantém um trabalhador por até 12 segundos, tenta conectar em loopback e tenta novamente quando a sessão é interrompida. Em `node .\native\test_reconnect.js 4920`, o receptor interrompeu de propósito a primeira conexão após duas amostras. A DLL reconectou e enviou mais dez amostras, todas com o valor `1729` do jogo pausado; o injetor retornou sucesso. O teste foi repetido após corrigir o encerramento do receptor e confirmou a mesma sequência de conexões. A interrupção foi de uma conexão TCP, não uma prova de queda e retomada do processo servidor inteiro.

O teste tem duração limitada, usa uma conexão por vez e reinicia a numeração por sessão. Não garante entrega das mensagens durante a queda, nem autenticação, persistência, sincronização ou conectividade entre PCs. O módulo permanece carregado até o jogo fechar; testes repetidos aumentam sua contagem de referências.

## Ponte híbrida mod e DLL

O usuário autorizou usar mod para acessar eventos e dados já expostos pelo jogo, mantendo REA para os limites nativos, como geometria de paredes e modo construção. `probe/Observation.cs` agora entrega à DLL `TS3ModBridge.dll` eventos de seleção e interação com `EventTypeId`, `SimDescriptionId`, `ObjectId` do ator e do alvo quando disponíveis. O valor zero indica ausência de identificador neste protótipo, não uma identidade global comprovada. A fila nativa de 256 eventos usa sincronização, preserva FIFO e conta eventos descartados quando cheia; o callback não executa operações de rede.

O mod e a DLL compilaram. `node .\tools\test-mod-bridge.js` executou um processo C# x86 independente e verificou passagem para DLL nativa, inteiros de 64 bits, FIFO e limite de capacidade. Esse teste não executou o mod no jogo, não demonstra resolução da DLL pelo runtime do jogo, não envia a fila pela rede e não valida IDs entre instalações ou saves. Os binários estão em `artifacts`; nenhum pacote ou DLL dessa nova ponte foi instalado. O consumidor da fila, integração com transporte, empacotamento e prova no jogo ainda faltam.

Como pistas para futura análise nativa, uma busca nos bytes do TS3W com hash verificado encontrou strings `ScriptCore.Objects::Objects_GetPosition` e `Objects_GetTransform`; não se estabeleceu ainda a função associada, ABI ou objeto de entrada. A reanálise Ghidra iniciada para essa busca foi interrompida quando a direção mudou para a ponte híbrida; não se deve confundir as strings com funções validadas.

### Pacote e rede de eventos: progresso e pendência

O consumidor `TS3TransmitEvents` envia eventos da fila via TCP local, preserva o item até o ACK e impede consumo concorrente. Um teste C# x86 auxiliar enviou dois eventos sintéticos através da DLL e confirmou recepção, ordem e preservação do ID `18446744073709551600`. A queda depois do recebimento e antes do ACK pode gerar reenvio duplicado; o worker dura cinco segundos e não tenta reconectar. Ainda não é um servidor de multiplayer.

Criou-se um `.package` com S3SA, XML e mapa de nomes. O assembly foi extraído do primeiro pacote e conferido por SHA-256 contra o original; a chave FNV64 foi conferida também contra a chave de `teste01.package`. O pacote e a DLL foram instalados com nomes próprios. O jogo listou `TS3MultiplayerObservation.package` na tela de scripts encontrados, mas duas tentativas, inclusive com mapa de nomes, não produziram o log esperado nem carregaram a DLL após selecionar um Sim. Portanto, o reconhecimento do pacote não comprova inicialização do mod, e não houve evento real transmitido. A causa ainda não foi estabelecida.

O usuário autorizou encerrar o TS3W e pediu futuras execuções em janela. Após encerrar o processo de teste sem salvar, `Options.ini` foi configurado com `fullscreen = 0`; isso foi verificado no arquivo, mas ainda não foi confirmado por uma nova execução. A DLL instalada está em `Game/Bin/TS3ModBridge.dll` e o pacote em `Mods/Packages/TS3MultiplayerObservation.package`; ambos são artefatos de teste próprios e não substituíram os arquivos anteriores.

### Diagnóstico de inicialização do mod

O tutorial indicado pelo usuário exige `[assembly: Tunable]` além do atributo no campo. O primeiro assembly não tinha esse atributo; foi corrigido em `probe/Observation.cs` e a presença foi confirmada no IL compilado. O XML do pacote foi extraído e contém `kInstantiator`; o FNV64 coincide com `TS3MultiplayerObservation.Bootstrap`. O `scriptCache.package` anterior foi preservado em `artifacts` antes dos testes. A versão v6 também tenta mostrar uma notificação ao terminar de carregar o mundo e marcar o bootstrap por DLL nativa.

O TS3W foi aberto com `fullscreen = 0` e observado como janela com barra de título. Até a última verificação não foi observado o log de bootstrap nem a marca nativa; reconhecimento do pacote pelo menu não prova execução. A sessão v6 chegou ao menu e a validação no mundo segue pendente. A comparação de fluxo local com eventos sintéticos continua válida, mas ainda não existe prova de transmissão de evento real. Não foi identificada a causa residual; não afirmar que o atributo ausente era a única causa.

### Evento real recebido por socket com ponte de memória

O teste posterior mostrou no jogo `EntryPointNotFoundException: TS3BridgePing`; o REA confirmou o export com o nome correto na DLL, sem demonstrar que o runtime o resolvesse. A abordagem foi substituída, para o teste, por uma área de memória não gerenciada de propriedade do mod, com assinatura e um único slot de evento, localizada pela DLL nativa no processo. A ideia foi inspirada no S3IO; a implementação aqui é própria e usa um protocolo de evento diferente.

Em 2026-10-29, o jogo em janela, processo 18128, carregou o pacote v12. A DLL `artifacts/native/TS3ModBridge.dll` foi injetada e o receptor `tools/test-real-event-socket.js` escutou em `127.0.0.1:47636`. Recebeu e confirmou uma mensagem com `eventType=370`, que a enumeração extraída do jogo identifica como `kInteractionSuccess`. O worker retornou 0 após o ACK e o registro foi salvo em `artifacts/real-event-socket-result.json`. Os identificadores foram transportados como texto decimal, mas sua semântica e correspondência entre saves não foram validadas independentemente.

A prova é local e limitada: há apenas um slot, eventos adicionais podem ser descartados enquanto ele estiver ocupado, o worker dura 15 segundos, a DLL é injetada manualmente e não existe reconexão, autenticação ou sincronização de dois jogos. A confirmação do socket não demonstra sincronização multiplayer nem robustez sob carga. O nome da assinatura e o layout são experimentais; o buffer permanece alocado durante o processo.

### Seleção de Sim entre duas instâncias em janela

O pacote v13 substituiu o slot de saída por uma fila circular de 256 entradas e uma caixa de entrada de um evento. `TS3RingBridge.asi` inicia pelo carregador existente, localiza a fila do mod, conecta ao relay local `127.0.0.1:47637`, preserva o evento até ACK e reconecta ao perder a conexão. O callback do jogo processa eventos recebidos na thread de simulação; por enquanto apenas `kEventSimSelected` é aplicado, por `SimDescription.Find` e `PlumbBob.SelectActor`. O limite de 200 eventos foi retirado. A fila conta descartes quando cheia; ela não garante que nunca haja perda.

Para teste na mesma máquina, a segunda instância usa uma cópia do save e do pacote em `artifacts/second-game/Documents`. Um hook experimental redireciona `SHGetFolderPathW` para essa pasta somente quando o processo recebe `TS3_TEST_DOCUMENTS`; o log confirmou uso do caminho. O mesmo processo recebe uma alteração específica no mutex `0xb9ab00183ae38de0`, após a tentativa sem ela ter encerrado o segundo processo. Essa adaptação está vinculada a esta versão do executável e não foi validada como solução geral de isolamento.

Em 2026-10-29, os processos 19624 e 20352 abriram em janela e carregaram cópias do mesmo save. Selecionar Victoria no processo 19624 gerou no relay o evento `source=19624-414151546 sequence=6 eventType=2 sim=154 targets=1`; a janela do processo 20352 passou a mostrar Victoria selecionada. Em seguida, selecionar Beau no processo 20352 gerou `source=20352-414171265 sequence=10 eventType=2 sim=152 targets=1`; a janela 19624 passou a mostrar Beau selecionado. As duas janelas responderam após os testes. Durante a observação posterior não houve eco de seleção registrado, mas o mecanismo de prevenção de eco não foi testado exaustivamente.

Separadamente, com uma instância anterior, o relay foi interrompido, uma seleção foi feita e o evento chegou após o relay reiniciar; os logs do worker registraram perda e reconexão. O teste `node .\\tools\\test-event-relay.js` passou para ordenação, deduplicação, reconexão do cliente receptor, fila cheia e IDs de 64 bits usando clientes de teste. Isso não prova resiliência completa das duas instâncias a reinícios, estouro ou quedas em todas as fases.

O relay mantém as filas apenas em memória, atende somente loopback e não autentica jogadores. O ACK ao emissor confirma que o relay aceitou o evento, não que outro jogo o aplicou; a caixa de entrada também é reconhecida antes de sua aplicação. A reentrega pode duplicar eventos em algumas falhas, e o descarte da fila de saída é possível. IDs de Sims foram compatíveis neste teste de cópias do mesmo save; outros mundos e saves não foram validados. Interações, posição, paredes, estado do mundo e construção ainda não são reproduzidos no outro jogo. A execução simultânea e os hooks são experimentais; não salvar as partidas de teste como prova de integridade.

### Teste direto da DLL do projeto

O usuário dispensou a montagem pela interface S3PE. Foi gerado o pacote v7 usando o build de `probe-project`; a DLL extraída do S3SA tem o mesmo SHA-256 `fa62c51637e2a20bfaa40d952885e3f9ad39a56b68a0f35cb6551628e489517c`. O pacote instalado anterior e o cache foram preservados em `artifacts`. O jogo PID 20352 foi iniciado em janela, listou o pacote e carregou Sunset Valley. Não foram observados o log do bootstrap nem a marca de `TS3BridgePing`, e `TS3ModBridge.dll` não constava dos módulos consultados após o carregamento. A tentativa de selecionar outro Sim foi interrompida por detecção de entrada do usuário; não se comprovou recepção ou transmissão de evento real. O jogo permaneceu aberto. A causa da ausência da marca ainda não está determinada.

### Tentativa posterior: isolamento de notificação

O REA inspecionou o build `fa62c516...`, confirmou PE gerenciado x86, metadados `v2.0.50727` e os atributos na inspeção estática (`ev_364012b8578eafb4117dec7261ffcaf5463002ccbb2690306060356a81aff8b3`). Ajustou-se `OnWorldLoad` para que falha ao exibir notificação não impeça o registro de listeners, com mensagens visuais distintas para a ponte e eventos. Versão v8 foi instalada e Sunset Valley carregou; a DLL nativa não constava na lista de módulos e não se encontrou o log nem o marcador. Versão v9 adiciona notificação por evento e foi compilada e instalada, preservando pacote e cache anteriores; PID 14612 abriu em janela. No momento da verificação, o processo respondia, mas o jogo não estava visível na captura, e não se verificou o carregamento do mundo da v9; também não havia marcador ou DLL nativa carregada. Nenhum evento real foi comprovadamente transmitido, e a causa da inicialização continua em aberto.
