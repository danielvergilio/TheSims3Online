<!-- project-agility-rule -->
Regra permanente: agir com agilidade, evitar overengineering, reutilizar o existente e validar de forma focada; aprofundar com REA/Ghidra apenas quando necessário. Consulte AGENTS.md e NRAAS-CONSULTA.md na raiz do projeto.

# NRaas — consulta prática para o multiplayer TS3

**Regra de trabalho:** agir com agilidade sem perder qualidade. Agrupar pedidos relacionados, localizar o ponto responsável, fazer a menor alteração suficiente e executar apenas as validações relevantes. Usar REA/Ghidra quando houver uma dúvida concreta no binário; evitar investigação ampla, abstrações e testes repetidos sem necessidade. Consultar este guia antes de redescobrir APIs já mapeadas.

Origem: [Chain-Reaction/NRaas](https://github.com/Chain-Reaction/NRaas). Cópia local completa: `artifacts/references/NRaas` (fora do Git). Commit consultado: `2f57186714e5d2c5805fd3bd2942083186708594`, em 01/11/2026.

**Escopo real:** árvore inteira inventariada: **6.560 arquivos, 5.112 fontes C# e 75 diretórios de primeiro nível**. Houve leitura do README e das fontes relevantes indicadas abaixo. Isso não é uma auditoria semântica linha por linha de todo o repositório. O índice reproduzível `artifacts/nraas-index.json` contém todos os caminhos e contagens por módulo; gerar com `node .\tools\index-nraas.js`.

## Como usar as referências

Os caminhos deste guia são relativos à cópia local NRaas. `README.md:9` informa que `Sims3/` contém DLLs EA **desprotegidas**, com membros tornados públicos, e diferentes das DLLs reais. Um acesso direto que compila no NRaas pode exigir reflexão ou outra API no nosso mod. Confirmar a assinatura nas DLLs extraídas do jogo e compilar contra elas antes de aplicar.

O NRaas é fonte de padrões de modding, não um sistema de rede. Ele não fornece sincronização multiplayer, consenso entre instâncias ou detecção de queda de VPS. Aproveitar o mecanismo EA necessário sem instalar a coleção toda, copiar configurações de autonomia/progressão ou carregar módulos como dependência sem necessidade.

O README descreve algumas limitações de compilação em `README.md:26`: projetos incompletos, referências Store ausentes e problemas de compilador. Também chama Porter de explorador de packages; a árvore distingue `NRaasPorter/PorterSpace/Options/Pack.cs` e `Unpack.cs` de `NRaasPacker/PackageSearch.cs`/`XmlEditor.cs`. Para essas funções, conferir a fonte responsável.

## Mapa dos 75 diretórios

O mapa agrupa todos os diretórios de primeiro nível por área. É um roteiro de navegação; a existência de uma pasta não comprova que cada recurso esteja completo ou compatível com a versão instalada do jogo.

| Área | Diretórios | Onde ajuda |
| --- | --- | --- |
| Infraestrutura | `NRaas`, `NRaasBootStrap`, `BootStrapCreator` | Ciclo de vida do mundo, helpers, injeção e descoberta de implementações. |
| Administração de Sims | `NRaasMasterController`, `NRaasMasterControllerCheats`, `NRaasMasterControllerIntegration`, `NRaasMasterControllerProgression`, `NRaasMasterControllerExpandedTattoo`, `NRaasMasterControllerTest` | Motivos, dinheiro, relações, CAS, seleção e ferramentas de diagnóstico. |
| Progressão | `NRaasStoryProgression`, `NRaasStoryProgressionCareer`, `NRaasStoryProgressionExtra`, `NRaasStoryProgressionMoney`, `NRaasStoryProgressionPopulation`, `NRaasStoryProgressionRelationship`, `NRaasStoryProgressionSkill`, `NRaasStoryProgressionTemplate` | Separar geradores de população, economia, relações e situações. Não ativar essa progressão no multiplayer. |
| Manutenção | `NRaasOverwatch`, `NRaasOverwatchExpanded`, `NRaasErrorTrap` | Limpeza de objetos/Sims, alarmes e investigação de falhas. Evitar importar resets indiscriminados. |
| Caminhos e transporte | `NRaasGoHere`, `NRaasTraffic` | Routing, situações de transporte e produção de tráfego. |
| Papéis e serviços | `NRaasRegister` | Roles, NPCs e restrições de população. |
| Mundos e famílias | `NRaasTraveler`, `NRaasMover`, `NRaasPorter` | Transições, viagens e empacotamento de famílias; identificar fluxos a bloquear. |
| Mapa e retratos | `NRaasTagger`, `NRaasPortraitPanel`, `NRaasRelationshipPanel`, `NRaasSecondImage`, `NRaasSelector`, `NRaasHomeOpener` | MapTags, painéis e seleção. Não transferir controle de um jogador para outro. |
| Roupas e aparência | `NRaasDresser`, `NRaasDecensor` | Trocas de outfit e apresentação. |
| Motivos, tempo e sonhos | `NRaasRelativity`, `NRaasDreamer`, `NRaasSleepFreedom` | Motivos, cadência de simulação, desejos e condições de ações. |
| Tuning e ambiente | `NRaasRetuner`, `NRaasTempest`, `NRaasVector` | Tunables, clima e sistemas que podem gerar efeitos locais. |
| Carreiras e comércio | `NRaasCareer`, `NRaasConsigner`, `NRaasCupcake`, `NRaasWrittenWord` | Carreiras, consignação e objetos com estado econômico/persistido. |
| Animações e ocultos | `NRaasAnimator`, `NRaasHybrid`, `NRaasAntiMagicScroll` | Animações e comportamento de ocultos/objetos especiais. |
| Leitura e containers | `NRaasOnceRead`, `NRaasOnceReadTablet`, `NRaasPocketProtectorPotionCase`, `NRaasPocketProtectorTablet` | Leitura, tablet e inventários de objetos especiais. |
| Banheiro e privacidade | `NRaasShooless`, `NRaasShoolessRoutineMachine`, `NRaasShoolessUberToilet` | Condições/privacidade e substituições de interações. |
| Relações íntimas e variantes | `NRaasWoohooer`, `NRaasWoohooerEiffelTower`, `NRaasWoohooerFixerCar`, `NRaasWoohooerHotAirBalloon`, `NRaasWoohooerKamaSimtra`, `NRaasWoohooerMassageTable`, `NRaasWoohooerSauna`, `NRaasWoohooerShowerOutdoor`, `NRaasWoohooerToiletStall` | Interações sociais compostas, callbacks, convites e variantes de objetos. |
| Salvamento e inicialização | `NRaasSaver`, `NRaasNoCD` | Localizar salvamento automático, pausas e inicialização. Saver é consulta, não deve ser habilitado na sessão sem saves. |
| Diagnóstico e packages | `NRaasDebugEnabler`, `NRaasPacker` | Operações de depuração, recursos e edição de packages. |
| Esboços incompletos | `NRaasChemistry`, `NRaasEconomizer` | README indica código incompleto; não tratar como implementações prontas. |
| Coleções e suporte | `Ani`, `Obsolete`, `Conversion`, `Sims3`, `STBL`, `unSTBL` | Mods Ani, versões antigas, conversão, DLLs de referência e tabelas de texto. |

## Atalhos para os pedidos multiplayer

| Pedido | Fonte comprovada | Aplicação e cuidado |
| --- | --- | --- |
| Needs máximas | `NRaasMasterControllerCheats/MasterControllerSpace/Sims/Intermediate/MaxMotives.cs:19`, `:48`, `:54` | Lista os motivos e usa o **máximo do tuning**, inclusive atualização de buffs. Nem todo motivo tem escala 0–100. Preencher uma vez não trava o decaimento. |
| Dinheiro | `NRaasMasterControllerCheats/MasterControllerSpace/Households/FamilyFunds.cs:61` | `Household.ModifyFamilyFunds(delta)` aplica a alteração pelo contrato do jogo. Definir autoridade e revisão na rede para evitar que uma réplica republique uma correção recebida. |
| Relationships | `NRaasMasterController/MasterControllerSpace/Sims/Intermediate/RelationshipValue.cs:63`, `:79` | `Relationship.Get(a,b,true)` e `LTR.SetLiking`. Liking é só parte da relação: amizade/romance, bits e contexto transitório não são equivalentes a esse número. |
| Ícones de jogadores | `NRaasTagger/TaggerSpace/Helpers/MapTagHelper.cs:43`, `:70` | Obtém o MapTagManager do ator ativo e adiciona um tag para outro Sim; trata troca/remoção de tags existentes. |
| Tag sempre elegível | `NRaasTagger/TaggerSpace/MapTags/TrackedSim.cs:26`, `:603` | Subclasse `MapTag` e `FilterType`. O filtro nativo pode esconder tags; não basta chamar AddTag. `ClickedOn:34` pode selecionar outro Sim com Ctrl+clique: não copiar esse comportamento para jogadores remotos. |
| Outfit atual | `NRaasDresser/DresserSpace/Helpers/SwitchOutfits.cs:29`, `:36` | Há trocas provocadas por objeto, cômodo e mudança de lote, além de escolhas do jogador. Eventos ajudam a detectar mudanças fora da fila explícita. |
| Troca sem giro | `NRaas/Helpers/SwitchOutfits.cs:10`, `:23`, `:80` | Valida estado pendente, destruição e restrições antes da troca. Categoria/índice não substituem sincronização dos recursos de roupas se o catálogo do Sim mudou. |
| Envelhecimento | `NRaasMasterControllerCheats/MasterControllerSpace/Sims/Intermediate/AgeBase.cs:103` | Demonstra cancelamento de alarmes de aging por Sim. Verificar também configuração global e `SimDescription.AgingEnabled`; não confundir mudar idade com desativar envelhecimento. |
| Modais | `NRaasTraveler/TravelerSpace/States/InWorldStateEx.cs:197`, `:509` | Usa `ModalDialog.EnableModalDialogs` durante transições. Conferir cada Show/constructor: esse flag não é um interceptador universal. |
| Save e pausas | `NRaasSaver/Saver.cs:155`, `:270`, `:347` | Localiza alarmes de save e chamada `OptionsModel.SaveGame`. O objetivo do nosso mod é bloquear esses caminhos, não copiar a política do Saver. |
| Celulares | `NRaasOverwatch/OverwatchSpace/Loadup/CleanupCellPhones.cs:39`; `NRaasWoohooer/WoohooerSpace/Helpers/PhoneEx.cs:57` | Inventário pode conter phones duplicados; chamadas aleatórias usam pesos. No multiplayer, preservar identidade dos itens e bloquear interações/dispatcher em vez de destruí-los fora do sincronizador de inventário. |
| Eventos e desejos | `NRaasDreamer/Dreamer.cs:43`, `:49`, `:57` | Enumera EventTypeId e registra listeners imediatos; demonstra que observar o evento atualiza outros sistemas. Listener não é um veto anterior ao efeito. |
| Injeção/ciclo do mundo | `NRaas/Common.cs:85`, `:267`, `:301`, `:427` | Preload, load, objetos novos e Sims novos. Uma política só aplicada ao carregar pode ser perdida quando o jogo recria componentes ou importa itens. |
| Queda/VPS e cancelamento global | Sem implementação multiplayer no NRaas | Continuam pertencendo ao nosso protocolo, heartbeat e lifecycle de ações. Consultar `native/ring_bridge.cpp`, `tools/event-relay.js` e `probe/NetworkLifecycle.cs`. |
| Nome sobre a cabeça | Tagger é referência de MapTag, não do overlay 3D | Nome persistente e balão temporário devem compartilhar a projeção do Sim, com espaços verticais separados. O código responsável é o overlay do nosso projeto. |

## Evidência EA que evita atalhos errados

Save e retomada de tarefas: consultar [SAVE-E-RETOMADA.md](SAVE-E-RETOMADA.md), investigacao REA de 03/11/2026. O motor persiste frames, ponto de execucao, valores/referencias e yields nativos elegiveis. Uma tarefa gerenciada foi transferida entre processos e retomou sem recomecar, sem salvar o mundo. O teste separado de S3MM confirmou colisao de identidade entre hook baked e corpo original, inclusive na desserializacao; nao usar o serializer EA diretamente nesses frames. O grafo nativo e a restauracao do protocolo MP ainda exigem integracao e prova. NRaas `NRaas/Common.cs:2503` fornece o padrao de destruir explicitamente uma FunctionTask ao terminar; `Sims3/Compiler/Exception.cs:84` e ErrorTrap demonstram invalidacao intencional de contextos para reset, nao um transportador multiplayer.

Arquivos abaixo pertencem ao **nosso projeto**, não ao clone NRaas:

- `artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il:1999813–1999861`: `OptionsModel.SaveGameSynchronous` (chamado por SaveGameTask) verifica `mUIDisableSave` antes de salvar. É a proteção de salvamento; esconder botão sozinho não cobre o método.
- `artifacts/autoload-managed/managed-flow-UI-all.il:179423–179453`: `PopupMenu.Show` cria a popup sem verificar `EnableModalDialogs`. Por isso o menu Puck também precisa de bloqueio de botão, entradas e atalhos.
- MapTags: Systems IL `1361838–1361851` encaminha `RefreshTag` para o update de UI; UI IL `253558–253621` oculta/reexibe o ícone e `254155–254190` refaz `WinAttachToObj`. Não chamar RefreshTag a cada pump para acompanhar posição: o vínculo nativo com ObjectGuid já acompanha o Sim. Atualizar apenas quando atributos relevantes mudarem.
- `artifacts/autoload-managed/managed-flow-UI-all.il:679419–679436`: IDs de Save, Save As, Edit Town, Main Menu e Quit; `Invalid` vale **17**, não zero, que é SaveGame.
- `artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il:1742308–1742363`: com PhoneService nulo, RegisterPhone/PlaceCall não despacham chamadas.

As APIs do NRaas e o IL são evidência estática. Compilação e testes isolados não comprovam efeitos visuais, comportamento do importador nativo ou compatibilidade universal dentro de TS3W. Quando testes reais forem autorizados, validar o cenário alterado e registrar o resultado, sem repetir toda a investigação.

## Outras ferramentas de investigação

GoHome flags=0: `NRaasPortraitPanel/PortraitPanelSpace/Dialogs/SkewerEx.cs:592` demonstra `GoHome.Singleton.CreateInstance` com prioridade UserDirected, e `NRaasGoHere/GoHereSpace/Interactions/GoHomeEx.cs:81` distingue o caminho `HudModel.PushGoHome`. Nos testes reais de 03/11, o CreateInstance produziu flags=0 e a acao foi capturada/confirmada/concluida pelo servidor com um cliente e depois replicada/concluida em duas instancias pelo /2; evidencias em `artifacts/gate-yield-fix/gohome-validation.json` e `gohome-pair-validation.json`. Nao usar flags=0 como motivo para ignorar admissao. A entrada tardia ainda nao foi validada. O censo separado `artifacts/save-resume-investigation/yield-census/` observou77 contextos da rota real: espera gerenciada, sem NativeYieldingCall; FollowRouteAction.OnLoad religa adaptadores e RouteStart. Nao presumir que toda espera de rota fica no campo de yield nativo.

A [referência de S3MM, Utility e S3SE](REFERENCIA-FERRAMENTAS-MULTIPLAYER.md) é material de consulta, sem alterar as regras do projeto. Priorizar S3MM quando houver um bloqueio concreto de instrumentação; avaliar Utility para funções auxiliares de CAS e evitar duplicar a ponte de I/O atual com S3SE sem necessidade demonstrada.

O [experimento S3MM de observação de routing](S3MM-EXPERIMENTO.md) fica separado do pacote multiplayer. Ele fixa API 3 e observa `UpdateWalkStyle` preservando a chamada original; compilação e testes auxiliares não comprovam compatibilidade no jogo. Consulte esse registro antes de instalar ou reinvestigar a integração.
