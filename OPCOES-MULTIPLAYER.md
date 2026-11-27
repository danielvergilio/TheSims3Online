<!-- project-agility-rule -->
Regra permanente: agir com agilidade, evitar overengineering, reutilizar o existente e validar de forma focada; aprofundar com REA/Ghidra apenas quando necessário. Consulte AGENTS.md e NRAAS-CONSULTA.md na raiz do projeto.

# Opções úteis para o multiplayer do The Sims 3

Revisão de 30/10/2026 a partir de [ARGUMENTOS-TS3W.md](ARGUMENTOS-TS3W.md), IL extraído do jogo e implementação atual do mod. Os argumentos ajudam a preparar a sessão; o transporte e a aplicação de estado continuam sendo responsabilidade do multiplayer.

## O que já foi aplicado

O helper [tools/game-startup.js](tools/game-startup.js) agora produz:

```text
TS3W.exe -w -disablestoryprogression -worldFile:"Sunset Valley.sims3"
```

O launcher principal, o inicializador alternativo do convidado e o teste de uma instância usam esse helper. A mudança entra na próxima inicialização por esses caminhos. Não houve nova execução do jogo nesta revisão; a seleção de argumentos, as aspas do save e a ligação dos consumidores foram verificadas no código e pelos testes existentes.

Os dois `Options.ini` também foram lidos. Ambos já tinham estes valores antes da mudança:

| Opção | Host | Convidado | Papel no teste atual |
|---|---:|---:|---|
| `enablestoryprogression` | 0 | 0 | Evita a progressão da história da EA por configuração. |
| `enableaging` | 0 | 0 | Envelhecimento separado da progressão da história. |
| `autonomylevel` | 0 | 0 | Autonomia desligada nas opções. |
| `petautonomylevel` | 0 | 0 | Autonomia de pets desligada nas opções. |
| `disableautonomyforselectedsim` | 1 | 1 | Controle da autonomia do Sim selecionado. |
| `enabletutorial` | 1 | 1 | Tutoriais ainda habilitados nas opções. |
| `enableintrotutorial` | 1 | 1 | Tutorial inicial ainda habilitado nas opções. |

Nenhum desses arquivos foi regravado nesta revisão. O mod já chama `AutonomyRestrictions.SetLevel(OffForAllSims)` e `SetPetLevel(OffForAllSims)` em `Bootstrap.OnWorldLoad`. Portanto a desativação de autonomia já existe no mod; o argumento de história cobre outro sistema.

As duas cópias instaladas de `TS3MultiplayerObservation.package` tinham o mesmo SHA-256: `cbd316944a23935b05961dfca8b7e432ecab65a5408dcbf2290808237cebc0aa`. O pacote não foi recompilado ou reinstalado nesta revisão.

## Progressão da história: comportamento exato

Em `Sims3GameplaySystems.dll`, `StoryProgressionService.Initialize` (MethodDef `0x060120DF`) faz:

```text
V_2 = 0
GetOptionSetting("EnableStoryProgression", out V_2)
se V_2 == 0: retornar
se FindSwitch("disablestoryprogression") != null: retornar
se HasEditInGameModeSwitch: retornar
SetMode(Enabled)
```

O teste da chave está em `IL_009C`–`IL_00A6`; a ativação está em `IL_00AF`–`IL_00B0`. `StaticInitialize` (`0x060120D8`) cria uma instância nova; seu construtor (`0x060120F1`) só chama `Object::.ctor`. O campo `mMode` começa em zero, e o enum declara `Disabled = 0`, `Enabled = 1`, `Accelerated = 2`. Assim, a opção salva em zero ou o argumento presente impedem a ativação inicial desse serviço.

É um teste de **presença**: use `-disablestoryprogression`, sem valor. `-disablestoryprogression:false` também deixa a chave presente e continua impedindo a ativação.

### Limites que afetam o multiplayer

O argumento é consultado em `Initialize`. Ele não instala um bloqueio permanente:

- `OptionsModel.set_StoryProgressionEnabled` (`0x0600C6D7`) chama `SetMode(Enabled/Disabled)` diretamente conforme a opção escolhida, sem consultar o argumento.
- `Commands.OnStoryProgression` (`0x0600D20B`) também pode chamar `SetMode` depois da inicialização.
- `SetModeInternal` (`0x060120EE`) grava o modo e chama `Schedule` (`0x060120E3`). `Schedule` remove o alarme anterior; modo Disabled retorna sem agendar o próximo alarme diário/acelerado.
- A existência de um serviço em Disabled não implica que todos os métodos dessa classe estejam bloqueados. `FixUpAfterTravel` (`0x060120DE`) encaminha para `DoTravelActions` (`0x060120E6`), cujo corpo não testa `mMode`: há chamadas a geração de descendentes, mortes e tentativas de ações de viagem. Não foi provado que esses caminhos possam ser alcançados com qualquer configuração; o argumento sozinho não demonstra proteção contra eles.

Para uma política obrigatória durante toda a sessão, o próximo trabalho é fazer o mod controlar mudanças de opção e os fluxos de viagem, com estado verificável e autoridade definida. Um timer que simplesmente escreva Disabled repetidamente não prova que nenhuma ação ocorreu no intervalo. Esta revisão implementou a configuração da inicialização, sem afirmar esse bloqueio integral.

## Opções úteis para a próxima etapa

Estas opções foram separadas do conjunto já ativo. A decisão considera o mod atual, que replica parte dos eventos, interações, posições e construção e já desliga autonomia. Não se pressupõe sincronização completa da simulação.

| Opção | Utilidade para o multiplayer | Decisão nesta revisão / condição |
|---|---|---|
| `-worldFile:"save.sims3"` | Entrar na mesma partida sem escolha manual. | Já ativo e validado anteriormente em execução. Mesmo nome de pasta não verifica igualdade do conteúdo dos saves. |
| `-w` | Manter as duas janelas visíveis e facilitar testes. | Já ativo e validado anteriormente. |
| `-disablestoryprogression` | Evitar decisões independentes do serviço de história da EA na inicialização de cada cópia. | Adicionado ao helper comum. Análise estática e testes do launcher aprovados; sem nova execução. |
| `-tutorial:off` | Evitar dicas locais que interrompam ou desviem o fluxo de teste. | Candidato simples para o perfil multiplayer. `Tutorialette.AreTutorialTipsEnabled`, `0x0601060E`, interpreta `on/off`. Ainda não aplicado. |
| `-tutorialIntro:off` | Tratar o tutorial inicial como concluído e evitar sua sequência de entrada. | Candidato junto do anterior. `IntroTutorial.get_Completed`, `0x06011454`, retorna true para `off`. Não é uma opção para remover vídeos de abertura. Ainda não aplicado. |
| `-SimWhileMinimized:true` | Evitar o bloqueio de relógio causado pelo evento de minimização examinado. | Cadeia estática confirmada: `IsIconic` → evento `0x1EE1008` → máscara de bloqueio 2. O valor true evita acrescentar essa máscara. Outros motivos de pausa continuam valendo. Priorizar teste de ticks/fila com uma janela minimizada; ainda não aplicado nem validado em execução. |
| `-autonomy:off` | Reduzir decisões autônomas antes/depois de determinados ramos de inicialização. | Redundante como solução principal: o mod já desliga Sims e pets no carregamento. O argumento interfere em mais ramos de AutonomyManager; manter o controle explícito atual até distinguir Sims de jogador, NPCs e host. |
| `-SimulatorRandomSeed:N` | Reproduzir determinadas sequências de testes e investigar divergência. | Ferramenta de diagnóstico. Mesmo seed não garante mesma quantidade/ordem de chamadas aleatórias, relógio ou agenda de tarefas. Não usar como substituto de sincronização. Leitor `0xD7766D`. |
| `-nosound` ou `-nomusic` | Evitar áudio duplicado em testes com duas janelas no mesmo PC. | Opção local por instância. Não é requisito de rede; não foi imposta aos dois jogadores. Leitores `0x867184` / `0x865BD2`. |
| `-r:1280x720` | Padronizar capturas e reduzir custo de renderização nos testes locais. | Ajuste visual por máquina. O parser nativo usa `%ux%u` em `0xECB1AA`. O organizador de janelas e a projeção do overlay precisam continuar coerentes com o tamanho real. |
| `-hideTNS` | Reduzir notificações locais em capturas de depuração. | Opcional para diagnóstico. Suprime também avisos úteis; não é padrão multiplayer. `NotificationManager::.ctor`, `0x06000B6F`. |
| `-ForceShowSaveDialog` | Observar/controlar a escolha explícita do nome em um teste de salvamento. | Diagnóstico. Não resolve qual instância é autorizada a salvar. `OptionsModel.SaveGameSynchronous`, `0x0600C6FC`. |

## Opções que atrapalham se forem ligadas indiscriminadamente

| Opção / família | Efeito ou limitação relevante | Decisão |
|---|---|---|
| `speed` | Sua presença impede alterações de velocidade em `SetGameSpeed` especificamente no contexto Gameplay=1 e pula uma solicitação de velocidade 1 em PlayFlow. | Não bloqueia genericamente o contexto User=2 nem todos os caminhos de unpause; não é uma barreira universal de entrada pausada ou relógio compartilhado. Manter fora do padrão. Fontes `0x06001CB2`, `0x06009148`, `0x0600E650`. |
| `nodialogs` | Desliga `ModalDialog.EnableModalDialogs` pelo teste de presença em `GameflowOnPostInit` (`0x06001CBB`). | Não usar para contornar confirmações do jogo: isso pode alterar operações que dependem do resultado de um diálogo. Para o autoload, `worldFile` já resolveu o caminho. |
| `NoGameEntry`, `NoPlayFlow`, `defaultWorld` | Alteram a camada de entrada/playflow ou o mundo padrão do menu. | Não substituem carregar o save correto. Não acrescentados ao autoload já funcional. |
| `editInGameMode`, `saveInGameMode`, `eigpauseoverride` | Mudam condições do modo de edição e seus controles de pausa/salvamento. | Não equivalem a multiplayer; não usar como atalho para controlar a simulação normal. |
| `ResetScriptState`, `LoadScriptStacks`, `SaveScriptStacks`, `DisableIncompleteScripts` | Afetam configuração de execução/carregamento de scripts e pilhas. | Não alterar o comportamento de um save real sem avaliar a continuidade de interações e persistência. A presença de nomes não prova que seja seguro desligá-los. |
| `nopathplan*`, `nopathplanning*` | Participam da habilitação de planejamento de rotas no código nativo (`0xEC9967` e consultas seguintes). | Não usar para impedir Sims de agir: a replicação atual também precisa de rotas/interações funcionando. |
| `NoRender`, `RenderNoFill` | Consultas na configuração do renderer (`0xEC9E47` / `0xEC9E2E`). | Candidatos a uma investigação futura de instância de simulação sem desenho. Não foi provado um servidor sem Direct3D/UI, nem se os callbacks atuais do mod continuam funcionando. |
| `MT`, `ST`, `SP` | Selecionam condições de multithreading/afinidade; `SP` seleciona um bit de CPU. | Não significam modo multiplayer/singleplayer nem desligam progressão da história. Não forçar como correção de divergência. |
| `ScriptErrorAction` | O helper reconhece `reset`, `resetall`, `delete`, `disable` e o comportamento padrão. | Não aplicar respostas automáticas que possam modificar objetos/Sims de forma local e não replicada. Fonte `ScriptErrorWindow.SetDefaultAction`, `0x0601206B`. |
| `soaknsave` | Cria um AutoSave local, inclusive aceitando zero como inteiro válido no consumidor. | Não habilitar em cada cliente. O salvamento precisa de uma autoridade explícita. |
| `soaktest`, `DebugCrapUi`, `DebugLoadScreen`, verificações DnP e oportunidades | Testes, UI especial ou verificações adicionais. | Usar apenas quando a falha investigada exigir esse caminho. Não são acelerações gerais da carga ou da rede. |
| `ccinstall`, `ccuninstall`, `ccenable` | Operações de conteúdo personalizado. | Não pertencem à inicialização normal da sessão. Conteúdo deve ser compatível antes de iniciar a partida. |
| `ignoreMods`, `nocc`, caminhos de scripts/assets | Mudam quais recursos e scripts ficam disponíveis. | Não usar para “limpar” diferenças entre clientes: podem retirar componentes necessários ou mudar o mundo carregado. |
| Flags de shader, LOD, sombras, textura e cache | Ajustam gráficos/recursos; a análise atual não demonstrou efeito de sincronização. | Qualidade local separada do protocolo. Evitar impor o mesmo custo gráfico a todos os PCs. |

## Outros argumentos diretos com interesse para o mod

Todos abaixo são passados ao `TS3W.exe`. São opções para diferentes tarefas: não formam um comando único recomendado. A presença e os consumidores estão no código; os efeitos novos desta revisão não foram testados em execução. Nenhum argumento adicional desta seção foi aplicado ao launcher.

| Argumento / forma | Uso possível no desenvolvimento do multiplayer | O que foi estabelecido / limite |
|---|---|---|
| `-gameflow:"Namespace.Tipo,Assembly"` | Um ponto de entrada próprio para controlar preparação da sessão e ciclo de inicialização. | O valor substitui o tipo padrão `Sims3.Gameplay.Gameflow,Sims3GameplaySystems`, passa pelo objeto de tarefa e chega ao host de scripts em `0x76AE80`. Tipo, assembly e contrato precisam ser compatíveis; não é um servidor multiplayer pronto. |
| `-allscripts:"diretório"` | Escolher uma raiz de scripts para um ambiente de desenvolvimento. | Raiz de fallback dos dois conjuntos abaixo; não significa carregar qualquer DLL avulsa. Consultada em `0x7695F0`. |
| `-systemscripts:"diretório"` | Separar o conjunto de scripts de sistema usado no teste. | A raiz recebe os nomes originais `scripts.package` e `simcore.package`, em `0x769695`/`0x7696DC`. Precisa conter um conjunto compatível. |
| `-gameplayscripts:"diretório"` | Selecionar um conjunto de gameplay/Jazz de teste. | O carregador monta caminhos para `gameplay.package`, `Gameplay/GameplayData.package` e outro consumidor monta `Jazz/JazzData.package`. Esses são recursos originais procurados pelo executável, não um novo mod de autoload. |
| `-simtest` | Investigar o harness de teste já existente no motor. | A consulta `0xECBECE` ativa o indicador `0x11FFBDC`. Ainda não foi validado um cenário próprio de teste por essa rota. |
| `-script:Namespace.Classe` | Escolher a classe alvo do caminho de testes, potencialmente para cenários automatizados. | Consulta `0xECBEEB`, padrão `TestObjects.SimulationTest`; o nome alimenta a montagem posterior do objeto de script. A combinação com uma classe própria precisa ser implementada/validada. |
| `-NoRender` | Investigar uma instância de simulação com menor trabalho gráfico. | Desvia a configuração do renderer, passando pelos helpers `0x6E8410` e `0x6E8430`. Não foi demonstrado funcionamento sem Direct3D, sem janela ou sem callbacks de UI. |
| `-RenderNoFill` | Diagnóstico do custo de preenchimento/desenho da cena. | A presença grava true no campo +0x276 do renderer. Efeito final e ganho precisam de medição. |
| `-enableLifeEvents:false` | Desligar a flag do gerenciador de eventos de vida em um perfil de teste reduzido. | `LifeEventManager.CheckCommandLineSwitches` (`0x06009996`) converte o valor com ParseBool e grava `sIsLifeEventManagerEnabled`. Altera comportamento de gameplay/registro; não é uma otimização neutra já comprovada. |
| `-enableLifeEventSharing:false` | Desligar a flag de compartilhamento do sistema original de eventos de vida. | Grava `sIsLifeEventSharingEnabled`; esse sharing não é o transporte do nosso multiplayer. |
| `-enableLifeEventLightweightMode:true` | Experimentar o modo leve do sistema de eventos de vida. | Grava `sIsLifeEventLightweightModeOn`. Benefício de CPU/memória não foi medido. Não faz sentido tratá-lo como requisito junto do desligamento completo do sistema. |
| `-disableInGameAds:true` | Retirar a integração de anúncios/Impressions dos testes de sessão. | Em `0xECB9B9`/`0xECB9CB`, `Impressions/Disable` ou esta chave alteram o campo +0x4C0 do serviço retornado por `0x9E5310`. Não comprova ausência de toda conexão online. |
| `-speed:0` ou `-speed:1` | Solicitar velocidade inicial Pause/Normal em um teste controlado. | Não é barreira universal de lobby nem sincroniza relógios. A restrição posterior é específica de Gameplay=1, conforme descrito acima. |
| `-soaknsave:300` | Experimentar o AutoSave nativo na instância escolhida para salvar. | **Unidade agora confirmada no IL:** `AutoSave.Simulate` escolhe `StopWatch.TickStyles.Seconds = 5`. O intervalo 300 é comparado ao tempo em segundos; a rotina também altera SaveName e chama SaveGame. Cadência efetiva, pausa e regras de autoridade ainda requerem teste. |
| `-ForceShowSaveDialog` | Forçar escolha explícita de nome num teste de persistência. | Afeta o salvamento síncrono; não decide quem pode salvar numa sessão de rede. |
| `-MT`, `-ST` | Comparar condições internas com o indicador de multithreading ligado/desligado ao investigar uma divergência. | Não estabelecem determinismo nem controlam toda concorrência do processo. Fora do padrão de produção. |
| `-SP` | Investigar comportamento com afinidade em um único processador. | O código escolhe um bit da máscara de afinidade. Não é modo singleplayer nem progressão da história; pode reduzir capacidade. |
| `-campos:x,y,z`, `-camtarget:x,y,z` | Reproduzir um enquadramento para comparar capturas dos clientes. | Há efeitos na restauração da câmera e no ramo de entrada em LiveMode; não são necessários para a câmera de cada jogador ser independente. |
| `-RenderShadowsEnabled:false`, `-RenderReflectionsEnabled:false`, `-RenderPostProcessEnabled:false`, `-FSAALevel:0` | Comparar carga gráfica em testes com várias instâncias. | Leitores nativos específicos confirmados. Ganho e precedência perante ajustes posteriores precisam de teste; não há efeito de sincronização demonstrado. |
| `-DBCacheSubdirName:MultiplayerDCCache` | Experimentar uma subpasta de cache de conteúdo separada. | O default é `DCCache`. Não separa automaticamente saves, opções ou todo o perfil. |
| `-InstalledWorldsSubdirName:MultiplayerInstalledWorlds` | Selecionar outra subpasta de mundos instalados num ambiente de teste. | O default é `InstalledWorlds`. Não escolhe o save e a pasta precisa conter os mundos necessários. |

Os candidatos mais estratégicos para aprofundar são **gameflow**, a **seleção de raízes de scripts**, **simtest/script** e **NoRender**. Eles podem ajudar a construir uma inicialização/harness própria ou estudar uma instância dedicada à simulação. Isso é uma direção de engenharia, não uma confirmação de que já exista um servidor multiplayer pronto no executável.

As evidências novas estão em [cli-details.json](artifacts/multiplayer-options/cli-details.json), com identidades dos binários e hashes dos disassemblies. A unidade de autosave está preservada em [AutoSave-Simulate.il](artifacts/multiplayer-options/AutoSave-Simulate.il) e [StopWatch-TickStyles.il](artifacts/multiplayer-options/StopWatch-TickStyles.il). Reprodução: `node .\scripts\cli-multiplayer-details.js`.

## Prioridade técnica depois desta configuração

1. **Tempo e pausa:** escolher quem controla relógio/velocidade e como os demais acompanham. O relay atual transmite eventos, mas isso não estabelece um relógio comum.
2. **Autoridade das decisões:** definir quais Sims/NPCs/sistemas só decidem no host. Desligar a história e a autonomia reduz fontes de divergência; não replica motivos, carreiras, clima, serviços ou timers.
3. **Mesmo estado de partida e conteúdo:** comparar dados/versões além do nome do save. A seleção atual verifica a pasta, sem sincronizar os arquivos.
4. **Salvamento e retomada:** decidir quem salva, quando os clientes recebem o estado e como reentram. Evitar autosaves independentes como solução de rede.
5. **Verificação em execução:** observar o modo real de StoryProgressionService, avanço de ticks com a janela minimizada e estabilidade ao trocar opções/viajar. Separar processo aberto, chave presente e efeito observado.

Essas prioridades vêm dos consumidores examinados e das limitações do código atual; não significam que esses subsistemas já estejam implementados ou sincronizados.

### Por que minimização e pausa merecem prioridade

O leitor `0x76B3E6` grava a opção em `obj+0x2C`. O handler `0x76B410` recebe uma interface em `obj+0x10`, portanto sua leitura de `+0x1C` alcança o mesmo campo. O produtor de eventos consulta `USER32!IsIconic` em `0x4113F7`. Para o evento de minimização `0x1EE1008`, a opção false leva à adição da máscara 2 pelo helper `0x594300`; true pula essa adição. O evento de restauração `0x1EE1010` remove a máscara 2 via `0x594330`. O avanço do relógio em `0x594230` é interrompido quando a máscara agregada não é zero.

Isso estabelece um consumidor real do argumento, além da leitura do nome. Não estabelece que ele ignore pausas manuais ou todos os eventos de perda de foco.

No mod, `ProcessInbound` é agendado por `AlarmManager` em minutos de jogo; o callback `OnUiTick` não o chama, apenas publica contadores. Assim, a conexão TCP continuar aberta não comprova que mensagens estão sendo aplicadas com o relógio bloqueado. O teste de minimização/pausa deve medir transporte, avanço do relógio e aplicação dos comandos separadamente, respeitando a thread exigida pelo simulador.

A cadeia e a triagem de todas as 239 chaves/24 famílias estão em [review-nonstory.md](artifacts/multiplayer-options/review-nonstory.md); o script `scripts/mp-options-review.js triage` produz a classificação por chave. Essa cobertura é de triagem, não de decompilação completa de todos os consumidores.

O resultado estruturado fica em [triage.json](artifacts/multiplayer-options/triage.json): 1 proteção inicial aplicada; 5 prioridades operacionais (incluindo os argumentos de janela/save já existentes); 1 complemento ao controle de autonomia; 11 opções de laboratório; 49 fora do padrão por efeito sobre modo/política; 83 preferências locais; 89 sem benefício multiplayer demonstrado ou sem consumidor completamente examinado. As 24 famílias indexadas são caminhos/configurações de recursos.

## Evidências e reprodução

- [Classe StoryProgressionService completa em IL](artifacts/multiplayer-options/StoryProgressionService.il), extraída por streaming, sem manter o assembly inteiro em RAM.
- [Identidade do DLL, hash do dump e limites da extração](artifacts/multiplayer-options/story-extraction.json).
- [Opções e hashes dos pacotes antes da alteração](artifacts/multiplayer-options/profiles-before.json).
- [Opções e hashes atuais](artifacts/multiplayer-options/profiles-current.json).
- [REA: evidências exportadas](artifacts/multiplayer-options/rea-story-evidence.json). A inspeção de membros do DLL pelo REA atingiu o limite de representação de 64 MiB e devolveu cobertura parcial, sem corpos de métodos. Ela confirma identidade/tipo; o fluxo foi examinado no IL já extraído e validado, não inferido das coleções vazias do REA.
- [Notas dos argumentos gerenciados](artifacts/cli-arguments/managed-notes.md) e [catálogo estruturado](artifacts/cli-arguments/catalog.json).
- [Revisão das demais opções, cadeia de minimização e fontes do relógio](artifacts/multiplayer-options/review-nonstory.md).

```powershell
node .\scripts\multiplayer-options-analysis.js extract
node .\scripts\multiplayer-options-analysis.js profiles
node --test .\tools\game-startup.test.js
node --check .\tools\start-two-games.js
node --check .\tools\launch-second-game.js
node .\scripts\cli-catalog.js validate
```

A coleta `profiles` lê as opções e grava um relatório; não modifica `Options.ini`. O primeiro snapshot é preservado. Esta revisão não abriu instâncias do jogo, não alterou saves e não instalou dependências.
