# Save EA e retomada de interacoes

Investigacao de 03/11/2026 com REA, NRaas, IL local, Ghidra e provas no jogo real. Escopo: descobrir como transferir execucao em andamento sem atualizar o save. Contextos gerenciados (inclusive suspenso no gate inserido no metodo EA real) e uma rota nativa sem planejamento foram transferidos entre processos. Entrada tardia com continuacao de Sims/interacoes reais ainda nao foi implementada.

Restricao explicita do usuario: o save e uma base morta e nunca sera salvo durante a sessao. O servidor deve fornecer o estado vivo para entrada tardia. O mecanismo EA de save/load e referencia de pesquisa; gerar ou transferir novos saves nao e a arquitetura desejada.

## Conclusao

O TS3 possui persistencia do contexto de execucao das tarefas. A carga pode retomar uma tarefa no ponto salvo, com seus frames, valores, referencias e esperas nativas persistiveis. Isso explica a continuidade de interacoes em andamento. Nao e necessario assumir que toda interacao deve terminar ou ser cancelada para gerar um snapshot: a proposta anterior do multiplayer de exigir isso para todas as acoes foi prematura.

Nao ha garantia universal de restauracao: a implementacao contem falhas de serializacao, verificacao de metodos/referencias e caminhos de reset. A validacao deve cobrir esses contratos genericos e seus casos de falha, sem depender de uma lista manual de nomes de interacoes. Toda interacao continua sujeita a interceptacao e decisao do servidor.

## Evidencia e identidade

- ScriptCore.dll SHA-256 `d819df03e3e6d28c5c79334f7a69d92cef80fe6a98411d1f98f21b6169677f68`, MVID `3af857ee-565f-4f38-9ede-12b34a086c39`.
- REA LoadSaveManager/Simulator: `ev_8fef74ce0cc6578783c969b62914cf8211c28e6d69540b25f6c05da628c49324`.
- REA SavedTaskContext/TaskStateCollection/TaskControl/NativeYieldingCall: `ev_76f39675a9576d1d0e5264c25530fedee689938954e9371c2511deed59f99207`. CIL e chamadas examinados, sem executar assembly.
- Sims3GameplaySystems.dll SHA-256 `1e323c53399b18cc1fadb1b4a737534904f5eefd97c4b75cdff31dbfe8bb9ac5`. REA `ev_0bc891996d95e8c4731546f10387507197e61a6066bdf65c1f2d2b7cf63ca559` confirmou os tipos, mas excedeu o limite de representacao de 64 MiB antes dos membros. A conclusao sobre InteractionQueue vem do IL local existente, nao de uma decodificacao completa desse assembly pelo REA nesta rodada.
- Recorte reproduzivel: `node .\tools\inspect-save-resume-il.js`. Arquivos e evidencia selecionada em `artifacts/save-resume-investigation/`. JSON e um recorte identificado, nao um bundle REA completo.

## O que e gravado

`LoadSaveManager.SaveObjectStack` registra a tarefa em `TaskStateCollection`. `EndSaveObjects` adiciona essa colecao ao `PersistWriter` antes de finalizar a escrita do grupo de objetos.

`TaskStateCollection.WriteTask` chama `TaskControl.GetTaskContext` e grava:

- espera em ticks e callback de yield;
- objeto de espera nativa, se `CanBeSaved` permitir, atraves de `SaveNativeYieldObject`;
- identificacao do metodo suspenso e dos metodos de cada frame;
- `mIPOffset` (ponto de execucao), offsets de pilha, argumentos e retorno;
- objeto `this`, valores/referencias dos campos do frame e pilha de avaliacao.

Referencias nao sao simplesmente enderecos de memoria copiados entre processos. A escrita usa o sistema de persistencia, referencias de metodos e representacoes de pilha; a leitura resolve esses elementos novamente. A tabela de metodos inclui checksums.

Fontes: `managed-flow-ScriptCore-all.il:1189` (WriteTask), `:51299` (SaveObjectStack), `:51370` (EndSaveObjects). Os caminhos completos estao sob `artifacts/autoload-managed/`.

## O que acontece na carga

Precisao importante encontrada no fluxo completo: restaurar a interacao nao significa reproduzir literalmente todo estado transitorio nativo. RoutingComponent.PostWorldLoad chama ForceRouteReplan(true), que recalcula a rota a partir da posicao restaurada antes de rearmar FollowRouteAction.OnLoad. O contrato desejado e preservar o andamento logico da interacao e executar os fixups necessarios; nao cancelar/recriar a interacao inteira por entrada tardia. Evidencia estatica detalhada em `artifacts/save-resume-investigation/native-yield/ROUTE-RESUME.md`.

1. `LoadSaveManager.BeginLoadObjects` carrega o grafo gerenciado com `PersistReader.Load` e obtem a `TaskStateCollection` restaurada.
2. `TaskStateCollection.Read` resolve metodos e compara checksums. `ReadTask` reconstroi frames, valores, referencias e esperas nativas por `LoadNativeYieldObject`.
3. `LoadObjectStack` associa o contexto carregado ao `ScriptProxy` do objeto.
4. `RestoreObjectStack` chama `SavedTaskContext.Restore`. Este resolve referencias de pilha e chama `TaskControl.SetTaskContext`, seguido da restauracao de valores e referencias dos frames.
5. Existe tambem o caminho diferido `ScriptProxy.RestoreSavedTaskContext` -> `LoadSaveManager.RequestTaskRestore` -> `LoadSaveManagerTask.Simulate` -> `SavedTaskContext.Restore`.
6. `InteractionQueue.OnLoadFixup` percorre tanto a fila quanto `mRunningInteractions`, remove entradas invalidas, preserva a ordem das entradas validas e chama `OnLoadFixup` das interacoes. Falhas podem marcar o ator para reset.

Fontes ScriptCore IL: `:481`, `:689`, `:57`, `:50809`, `:50881`, `:50929`, `:7387`, `:7428`, `:51524`. GameplaySystems IL: `:1965069`; `InteractionInstance.OnLoadFixup` em `:8937` encaminha ao InteractionObjectPair.

`TaskControl_GetTaskContext`, `TaskControl_SetTaskContext`, `TaskControl_SaveNativeYieldObject` e `TaskControl_LoadNativeYieldObject` sao fronteiras nativas declaradas para `Sims3Common.dll`, mas os registros de icalls e implementacoes desta build estao no proprio TS3W.exe. A tabela em 0x108c608 liga Get/Set a 0xd83dd0/0xd84360. REA confirmou strings, referencias e bytes; Ghidra direcionado completou a disassembly das funcoes que a analise automatica nao definiu. Artefatos: `rea-native-bundle.json`, `native-task-candidates.json` e `native-targeted/`. Pseudocodigo possui limitacoes de convencao de chamada e fluxo; usar tambem as instrucoes `.asm`.

## Consequencia para o multiplayer

A direcao definida pelo usuario e capturar e restaurar estado vivo pelo protocolo do servidor, mantendo o save inicial imutavel. A sugestao anterior de gerar um save atualizado foi retirada. O mecanismo EA identifica os dados necessarios: grafo de objetos, filas, contextos de tarefas, referencias e esperas nativas, associados a uma revisao do servidor. Copiar somente familias ou filas de interacoes nao reproduz esse mecanismo.

Ha duas sincronizacoes distintas a preservar: o instante do mundo EA e o estado do protocolo MP. `NetworkLifecycle.ResetWireLifecycle` limpa os mapas de acoes e membros; `InteractionDecisionSync` limpa os registros de decisoes. Portanto, carregar apenas o save EA nao basta para religar uma tarefa restaurada a seu commit, autor, recursos reservados e decisoes ja consumidas. Esses vinculos precisam ser persistidos/restaurados junto ao snapshot, antes de retomar as tarefas.

Uma tarefa restaurada pode continuar dentro de `RunInteractionWithoutCleanup`, sem passar novamente pela entrada do metodo. Por isso o hook de entrada nao e, sozinho, uma barreira de restauracao; o bootstrap precisa manter a simulacao suspensa ate validar e religar as acoes carregadas. Esta e uma consequencia do mecanismo observado, ainda nao testada com nosso hook.

O servidor atual cancela acoes em `stopLiveActionsForJoin` e distribui um baseline fixo. A entrada deve receber um snapshot do estado vivo confirmado pelo servidor e alcancar a revisao corrente antes de executar. Esse snapshot e um estado de rede; nao e um novo save. A captura deve produzir um instante consistente sem cancelar indiscriminadamente as interacoes. Durante a preparacao do novo cliente, alteracoes posteriores precisam ser ordenadas e incorporadas. Replay de comandos sozinho nao foi demonstrado suficiente.

Os ponteiros e handles de um processo nao podem ser enviados como identidades portaveis. O caminho gerenciado em memoria foi validado entre processos, com remapeamento de referencia. A parte nativa continua exigindo transporte do grafo e reconstrucao de handles. O servidor Node nao possui o motor EA: capturar contextos requer cooperacao de uma instancia do jogo, enquanto o servidor valida autoria/revisao, conserva o estado confirmado e coordena sua entrega.

## Provas executadas sem salvar o mundo

Os testes usaram o launcher oficial /2, servidor isolado e perfis descartaveis. Nao chamaram SaveGame. Os componentes de diagnostico foram removidos apos cada teste; os componentes normais foram preservados ou atualizados pela correcao documentada abaixo.

1. **Retomada dentro do processo:** captura de tarefa suspensa em 345 bytes e restauracao em outra tarefa; local 137 continuou para 160, com uma entrada em cada tarefa. Log `runtime/1793744498621/s3mm-first-attempt.log:529-535`. O primeiro controlador se repetia depois do sucesso; a versao seguinte corrigiu seu ciclo de vida com destruicao explicita, seguindo NRaas Common.FunctionTask.
2. **Retomada entre processos:** processo de exportacao 20224 capturou task `25018156231872416` e foi encerrado. Processo novo 19700 recebeu os bytes e restaurou na task `42136650609144570`: `local=160 sourceEntries=0 targetEntries=1 fieldSource=False passed=True`. A tarefa de origem nao foi criada no destino; seu metodo nao recomecou. Logs `runtime/1793744919819/s3mm.log:529-535` e `runtime/1793745070940/s3mm.log:550-569`. O metodo suspenso tem IL identico nos dois modos. O transporte experimental foi hex no log, nao o protocolo MP.
3. **Integridade do save:** `save-integrity.json` nos dois diretorios registra SHA-256 por arquivo antes/depois; `baselineUnchanged=true` e `copyUnchanged=true` em ambos.
4. **Colisao de identidade nos hooks:** na mesma segunda instancia, um hook tipado baked manteve hook e corpo original suspensos na pilha. A captura mostrou dois handles diferentes para o mesmo token/metodo `SuspendingBody`; a leitura do buffer converteu ambos no mesmo handle. `aliasObserved=True`, com checksums iguais. Log `runtime/1793745070940/s3mm.log:552-565`. Nenhuma restauracao dessa pilha foi tentada.
5. **Wrapper com metodos estaveis:** 433 bytes e dois frames transferidos entre processos; corpo continuou de 137 para 160, guard nao reentrou, local do guard restaurado de -911 para 911 e finally executado uma vez. Logs `runtime/1793745560439` e `runtime/1793745707226`.
6. **Gate tipado e defeito de reflection:** `MethodInfo.Invoke` mudou `CheckYieldingContext` de true para false dentro da mesma tarefa e `Simulator.Sleep` lancou `NotSupportedException`. Com delegate tipado, a tarefa suspendeu; 937 bytes/tres frames foram transferidos para outro processo e retomaram dentro do gate, com corpo/finally executados uma vez. Logs `runtime/1793746505980` e `runtime/1793746628268`. O primeiro teste de reflection sem tratamento explicito repetiu a tarefa; a revisao 4r2 registrou a excecao e encerrou corretamente.
7. **NOBJ em memoria:** escritor/leitor nativo fizeram roundtrip de grafo vazio de 28 bytes, contagem zero, sem SaveGame. Log `runtime/1793746505980/s3mm.log:552-555`; limites e ABI em `native-persist/EMPTY-PROOF.md`. Ainda nao prova objetos/rotas nativos nao vazios.
8. **Rota nativa nao vazia:** 164 bytes, uma rota sem planejamento/execucao. Apos captura, opcoes da origem foram invertidas e a origem foi removida; o writer foi destruido antes da leitura. A factory EA criou uma nova rota e preservou owner, AGS e todos os bits de opcoes capturados, sem registrar handle no destino. Log `runtime/1793747659724/s3mm.log:530-534` e `native-proof.log`; verificacao em `native-route-validation.json`. O owner era o Sim selecionado da base antes do bootstrap MP, nao uma rota ativa do jogador. Prova dentro do mesmo processo, sem remapeamento de owner nem yield nativo.
9. **Rota nativa entre processos:** exportador12264 encerrado, importador10416 leu os mesmos164bytes (SHA256 `233af83f05eda157ff5e42b899ce6827caff946784c5af060c9a315c106a1063`) e reconstruiu a rota preservando owner/AGS/opcoes, sem criar uma rota de origem. Logs `runtime/1793748196647` e `runtime/1793748370656`, nativos em `native-proof.log`. Identidade do owner e numero bruto; sem planejamento, execucao ou remapeamento. `native-persist/cross-process/` conserva builds, input e validacao.
10. **Metodo EA duravel entre processos:** preload isolado selecionou a imagem EA pelo SHA e inseriu o gate tipado antes de sua carga, sem modificar o executavel/DLL EA em disco. Token `0x060000BE` preservado; MVID derivado `75ca71b5-0176-c227-bbb2-0df6bd518a1c`, checksum de runtime `3852884465`. Exportou964bytes/quatroframes em12264; importou em10416 com exatamente um frame de `RunInteractionWithoutCleanup`, retomou o gate com local160, origem nao reentrou, alvo remapeado, wrapperLocal911, finally uma vez e corpo original zero vezes (gate recusou). Mesmo par de logs acima, receipt nativo em `durable-preload.log`. O observer baked foi temporariamente retirado e restaurado pelo runnerfinally com SHA identico; preloader/probes removidos. Este e um teste de retomada no gate, nao de uma interacao EA em meio ao corpo.

`tools/validate-task-resume-evidence.js` verifica esses logs, identidades de processos, buffers, hashes dos saves e remocao dos diagnosticos.

## Correcao concreta do gate em producao

O callback publicado por `NetworkInteractions.cs` e consumido por `S3MMInteractionObserver.cs` agora e `Predicate<InteractionInstance>` com chave v2; a verificacao de instalacao usa a mesma versao. Remove a transicao por reflection que impedia a espera cooperativa. Nenhum filtro de flags foi relaxado. Erros registram a excecao completa e continuam negando a execucao.

Compilacao contra DLLs EA e 98 verificacoes de decisoes passaram. No jogo real, `RunInteractionWithoutCleanup` atravessou o hook instalado, suspendeu dentro do Predicate, retomou e recebeu recusa: `entered=True resumed=True body=0 passed=True`; registro original restaurado. Log `runtime/1793746931343`, manifesto `artifacts/gate-yield-fix/validation.json`, validador `tools/validate-production-gate-evidence.js`. O save original e sua copia permaneceram identicos. Esse teste isolado nao elimina a colisao de frames baked.

GoHome tambem passou no jogo com um cliente/servidor isolado: o diagnostico posicionou o Sim ocioso na entrada de outro lote vazio e enfileirou a interacao EA com flags=0. Captura1074bytes, envio, commit do servidor, inicio, retorno ao lote de casa, status2 sem cancelamento, drenagem e finalizacao C4 apareceram nessa ordem. Estado final `failed=False cancelled=False atHome=True queueCount=0 current=none`. Logs `runtime/1793747481927`; `tools/validate-gohome-runtime.js` verifica a ordem, resultado, save imutavel e remocao do diagnostico. A tentativa anterior em casa foi recusada pela fila EA antes de execucao (`runtime/1793747299323`); nao foi contada como sucesso. Replicacao em dois clientes continua fora dessa prova.

Uma prova posterior cobriu **duas instancias pelo /2**: jogador2 iniciou no lote do jogador1, sem teleport diagnostico. GoHome flags=0 foi confirmada no servidor e aplicada na replica; ambas concluiram status2 sem cancelamento, posicao `(701.8107, 32.7297, 899.0479)`, recibos de drenagem e C4/order47. O percurso demorou cerca de97s; a observacao automatica aos40s ainda mostrava a acao em andamento e nao foi tratada como conclusao. Logs `artifacts/gate-yield-fix/pair-runtime/1793747853508/player-{1,2}.log`; validador `tools/validate-gohome-pair-runtime.js`, manifesto `gohome-pair-validation.json`. Saves preservados e diagnostico removido. Sao dois processos no mesmo PC, sem testar entrada tardia.

O quarto teste confirma que sucesso ao desserializar/checksum igual nao garante retomada correta de frames S3MM. O codigo nativo reforca a causa: Get le `RTM+8` e grava o metodo no TaskFrame; Set resolve esse metodo para um RTM canonical. Alem disso, a captura consulta layout via metodo. Corrigir somente o lado de recebimento seria insuficiente se os dados ja forem capturados com o layout errado. Detalhes em `hook-persistence/FINDINGS.md`.

As provas de tarefas ainda nao contem espera nativa. A rota transferida e passiva; ainda nao ha restauracao de rota em execucao, interacao social, animacao nem mundo completo. O preloader e um artefato isolado de pesquisa, nao o interceptador de producao; seu caso de registro v2 nao nulo com tipo incorreto precisa ser endurecido antes de integracao.

## Caminho nativo identificado, sem arquivo de save

A investigacao direcionada encontrou o escritor de grafo em `0x7d44e0` e o leitor correspondente em `0x7d47b0`. O escritor recebe um adapter de stream, percorre objetos pendentes (inclusive dependencias adicionadas pelos callbacks) e emite o formato `NOBJ` (`0x4a424f4e`, versao `0x101`): tabela de classes/offsets, referencias de recursos e dados. O leitor valida esse formato, cria objetos por factories e invoca seus leitores. O corpo desses metodos nao exige um arquivo de save. Evidencia detalhada em `artifacts/save-resume-investigation/native-persist/`; nomes funcionais e prototipos recuperados sao interpretacao da disassembly, nao simbolos oficiais.

Isso fecha a separacao de canais: o stream gerenciado leva frames, objetos gerenciados e indices; o stream nativo leva os objetos a que esses indices apontam. `NativeHandleWrapper` resolve o indice pelo leitor nativo do destino. O teste interno `TestTaskSave` cria escritor nativo, mas nao devolve esse segundo stream: nao e por si so um snapshot portavel completo.

Identidades exigem reconciliacao explicita: `native-persist/OWNER-IDENTITY.md` demonstra que o leitor de Route restaura dois owners como uint64 sem remapeamento global. A API publica `Route.Follower` encaminha a `Route_SetFollower` e atualiza as duas copias sob mutex. Esse mecanismo e uma primitiva legitima para religar o dono; ainda nao cobre outras referencias de caminhos/yields/objetos do grafo.

Religacao nativa validada posteriormente em processo21972, run1793749139221: os164bytes do exportador12264 foram lidos, convertidos pela factory EA para handle registrado e associados ao Sim local MP17026703868485272144, diferente do owner7787005365755722464 da origem. Ambas as copias nativas do owner e as opcoes sobreviveram a destruicao do leitor. DestroyRoute removeu o handle normalmente. Os12 checks de `native-persist/rebinding/runtime-validation.json` passaram, saves intactos e diagnosticos removidos. A rota permaneceu passiva; nao houve wrapper Route gerenciado nem execucao de percurso.

O mecanismo investigado indica a seguinte implementacao para a entrada tardia:

1. Usar metodos duraveis para o gate que pode suspender aguardando o servidor. O hook baked atual perde identidade/layout de frames; weaving antes da carga pode manter o mesmo ponto de interceptacao e o mesmo veto, inclusive para flags zero, com MethodDefs persistentes.
2. O servidor estabelece uma revisao de captura. Uma instancia captura o grafo gerenciado, nativo e contexto do protocolo num mesmo limite de simulacao, sem salvar o mundo e sem cancelar indiscriminadamente as interacoes. A barreira nativa completa ainda requer prova.
3. O servidor conserva os buffers com manifesto de versao, identidades e revisao, usando seu armazenamento de artefatos; alteracoes posteriores pertencem a revisoes seguintes. Os logs/hex usados nos testes sao apenas transporte de laboratorio.
4. O receptor reconcilia objetos da base imutavel, carrega os dois grafos, resolve referencias e associa proxies/acoes/commits antes de liberar tarefas. `PersistReader.Load` ja pode modificar grupos vivos: a barreira deve anteceder a leitura, nao apenas os callbacks finais.
5. O receptor confirma estado aplicado e alcanca a revisao corrente antes de participar da simulacao. O atual `stopLiveActionsForJoin` nao pode simplesmente ser retirado antes desse caminho funcionar.

O detalhamento gerenciado, inclusive callbacks SACS, grupos externos que seriam escritos como null e a associacao de proxies, esta em `managed-state/WORLD-GRAPH-REQUIREMENTS.md`. A prova de tarefas nao equivale a uma prova do mundo completo; falta exercitar a parte nativa, a barreira e uma interacao real ponta a ponta.

Referencia para a barreira: `OptionsModel::SaveGameSynchronous` guarda velocidade/lock, chama `LockGameSpeed(0)` somente se ainda desbloqueado, faz `Simulator.Sleep(0)`, revalida bloqueios e chama a carga nativa de salvamento; finally restaura velocidade/lock. Recorte `OptionsModel-SaveGameSynchronous.il`, IL 0316-0362/04e7/064d-0675. Isso nao prova que apenas pausar a velocidade congele todo estado nativo; nao executar SaveGame no multiplayer.

## Pendencias delimitadas

Atualizacao de rota real: `yield-census/runtime-validation.json` passou com77 contextos de um GoHome flags=0 que terminou em casa. Durante FollowRouteAction.PerformRoute, o campo NativeYieldCall permaneceu zero, inclusive na espera longa; o IL confirma Sleep(uint.MaxValue) e mSleepingThread. OnLoad religa os adaptadores e chama RouteStart, ou acorda a tarefa conforme o estado. Logo, restaurar somente uma espera nativa opcional nao cobre a rota. Relatorio em `artifacts/save-resume-investigation/yield-census/FINDINGS.md`; o progresso exato da rota restaurada ainda exige prova.

Atualizacao da carga nativa: a EA nao aplica o grafo como simples atualizacao sobre objetos vivos da base. O caminho C6CF80 desmonta o mundo carregado por C6B780 antes de recriar lotes/camadas e objetos; IDs ja existentes podem ser recusados pelo criador nativo. A importacao MP precisa respeitar esse ciclo ou implementar reconciliacao explicita completa. A fonte de dados continua sendo estado em memoria do servidor, sem gerar um save. Detalhes em `native-world/` e `capture-barrier/`.

Evidencia adicional para o caminho sem save: `ScriptCore.CacheManager.Serialize(object, object)` retorna `byte[]`, criando `FastStreamWriter` e usando `ToArray`; a sobrecarga interna usa `PersistWriter.AddGroup/Begin/AddObject/End`. IL ScriptCore `:22456` e `:22494`; evidencia REA em `artifacts/save-resume-investigation/rea-memory-serialization.json`. Isso confirma uso do serializer gerenciado em memoria. Nao comprova captura do mundo inteiro nem das esperas nativas: `TaskStateCollection.WriteTask` depende tambem de `LoadSaveManager.CurrentNativeWriter`, cujo contexto precisa ser resolvido separadamente. A investigacao dos leitores/escritores pelo REA tem ID `ev_ec9373ee63b1bad341ff8ddb938317eef0aabf53669c6eae147b1670cd780476`.

- Validar captura/restauracao de uma interacao longa e de uma social pelo mecanismo de estado vivo, em instancias descartaveis; verificar progresso, contrapartes, efeitos e ausencia de repeticao, sem gerar saves.
- Verificar compatibilidade de metodos alterados pelo S3MM com checksums e restauracao de frames.
- Mapear o ponto de suspensao/retomada e a captura consistente de objetos/tarefas em memoria; investigar os leitores/escritores nativos sem gravar o mundo em disco.
- Restaurar metadados MP, identidades de objetos e acoes ativas antes de liberar tarefas; preservar a identidade local de quem entra.
- Estender a transferencia entre processos ja comprovada para o grafo de uma interacao real, incluindo referencias e esperas nativas. A sincronizacao do estado vivo pelo servidor ainda depende dessa integracao.
