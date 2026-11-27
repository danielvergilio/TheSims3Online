# Ponto de retomada — atualizacao de 16/11/2026

Retomado a pedido do usuario em 16/11/2026. O primeiro teste desta retomada comprovou transporte entre dois processos de tres recursos em bancos MemoryDB privados, sem SaveGame nem alteracao dos saves; veja `artifacts/save-resume-investigation/memory-resource-db/RESOURCE-TRANSPORT.md` e `runtime/1794869687527/transport-validation.json`. Os diagnosticos foram removidos. Ainda nao ha snapshot atomico do lote nem entrada tardia preservando uma interacao real.

Em 16/11 o usuario pediu parar a investigacao apos registrar a prova. Esta nota registra aquele encerramento; nao e uma proibicao permanente de novas contribuicoes solicitadas. Nenhum commit/push tinha sido feito ate esta atualizacao.

## Requisitos que continuam valendo

- Save inicial morto e imutavel. Nunca chamar SaveGame para atualizar a sessao. Estado vivo deve ser coordenado/conservado pelo servidor.
- Todas as interacoes, inclusive flags=0, precisam passar por interceptacao e decisao do servidor: replicar ou cancelar. Nao depender de lista manual de interacoes.
- Entrada tardia precisa preservar continuacoes e andamento logico. Nao cancelar todas as acoes para admitir jogador.
- Usar caminho oficial /2, identidades/commits do servidor, perfis temporarios limpos. Preservar mudancas existentes; repositorio esta inteiramente fora do indice.
- Consultar NRAAS-CONSULTA.md antes de reinvestigar APIs. REA e Ghidra local foram usados; fontes NRaas sao referencia, nao prova da build Steam.

## Correcao de producao concluida

O gate por MethodInfo.Invoke impedia Simulator.Sleep: reflection transformava o contexto em nao-yielding. Substituido por Predicate<InteractionInstance>, chave v2, em probe/NetworkInteractions.cs e probe/S3MMInteractionObserver.cs; prontidao/fixture atualizadas em InteractionDecisionSync.cs e tools/tests/InteractionDecisionHarness.cs. Nenhum filtro de flags foi relaxado. Backups anteriores em artifacts/gate-yield-fix/before; nao reexecutar o script de backup.

Builds passaram; 98 verificacoes de decisoes. Probe do hook real suspendeu/retomou e negou corpo. GoHome flags=0 passou com um cliente e depois duas instancias /2, ambas concluiram no mesmo destino e servidor finalizou C4. Validador e evidencias em artifacts/gate-yield-fix/{validation,gohome-validation,gohome-pair-validation}.json. Producao instalada permanece observer S3MM com gate tipado; o preloader duravel e apenas pesquisa.

## Mecanismo aprendido e comprovado

1. EA serializa frames/ponto de execucao/locais/referencias/tarefas. Continuacao gerenciada transferida entre processos sem recomecar o metodo.
2. Hook baked S3MM colide na identidade persistida entre wrapper e corpo original. Captura/leitura canonizam mesmo token; nao restaurar esses frames. Preload isolado inserindo gate no MethodDef EA antes da carga passou entre processos (964 bytes, quatro frames, metodo real RunInteractionWithoutCleanup). Precisa endurecer registro v2 de tipo incorreto antes de eventual producao; nao alterar MVID/checksum sem nova identidade e preservar prova v1.
3. Grafo nativo NOBJ funciona em memoria; rota passiva de164bytes atravessou processos. Religacao por setter nativo atualizou ambos owners e sobreviveu a destruicao do reader; DestroyRoute removeu handle normalmente.
4. GoHome real teve77 contextos observados, todos NativeYieldCall=0; espera usa mSleepingThread e Sleep(uint.MaxValue). XML extraido do jogo confirma PostWorldLoad -> ForceRouteReplan(true) -> OnLoad: preserva interacao, recalcula trajeto desde posicao restaurada, rearma callbacks. Nao confundir com preservacao literal de toda fase nativa/animacao.
5. Raizes nativas sao Lots/Layers + Layer global, com contexto/writer compartilhados. Carga normal desmonta mundo anterior; sobrepor genericamente ao baseline colide IDs e acumula membros. Pode recriar ObjectGuid/groupIDs capturados exatamente apos teardown; handles/ponteiros locais sao recriados.
6. PersistReader.Load ja executa callbacks/Init e altera statics. EndLoadObjects restaura tarefas durante postloads. Excecoes por objeto podem ser engolidas; retorno normal nao comprova carga completa.
7. Bootstrap atual nao tem PersistableStatic; protocolo/identidade/transport/UI estaticos exigem projecao explicita. Instancias/delegates/locais MP ainda podem ser alcancados pelo grafo. WorldQuit atual reseta sistemas MP; coordenar ciclo de troca.
8. Banco nativo MemoryDB confirmado em memoria por implementacao e runtime. Instancia privada escreveu/leu24bytes, fechou wrappers e liberou referencias sem registro global nem alteracao do banco vivo.
9. Runtime confirmou icall na thread Simulator15044, distinta de Render16760. Async SaveGame normal tambem entra por tarefa do simulador. Steering e fases de animacao precedem execucao cooperativa das tarefas; isso fornece candidato de captura sincrona sem yield. Ainda NAO ha prova de barreira universal para workers/render/jobs.

## Novas evidencias desta continuacao

Todos os diretorios runtime abaixo ficam em artifacts/save-resume-investigation/runtime. Todos os processos encerrados e saves original/copia identicos por SHA.

- 1793748967800, PID3092: GoHome yield census;77 amostras, native0, chegou em casa. yield-census/runtime-validation.json passou7 checks. Diagnostic census removido.
- 1793749139221, PID21972: route rebinding de bytes exportados no processo12264; owner7787005365755722464 ->17026703868485272144, sobreviveu reader, cleanup normal. native-persist/rebinding/runtime-validation.json passou12 checks. DLL/ASI/log removidos com receipts.
- 1793750013399, PID21300: MemoryDB24bytes, PASS. memory-resource-db/runtime-validation.json verifica builds, save hashes, removals e archive. ASI SHA b9e789a2e368abbab360e40613efcce56ac9e6ef8e63049b012aee31fd4d5fab; DLL47878b2f07618e63a46588b1d1ea80dbeaeb74cc93d69b7672f132a1a07b041b. Arquivados nativedb-build.json, binaries, native-proof.log, installation receipts. Diagnosticos removidos.
- Mesmo PID21300: inventario de listeners/world via REA Frida, script SOMENTE leitura, sem hooks/chamadas de engine. Evidence ev_f7ab4b4995aa74b08eea09fd8519cde8b8547f8605d570245b51c291b4f04202. Bundle e live-persistence-inventory.json no runtime. Operacao limitada limpou sessao; close posterior confirmou nenhuma sessao aberta. Jogo encerrado depois. Observacao nao atomica, limitações de identidade do REA preservadas; build ligado separadamente pelo probe nativo SHA-pinned.

## Relatorios principais

- SAVE-E-RETOMADA.md: indice geral, provas anteriores, limites e arquitetura.
- artifacts/save-resume-investigation/capture-barrier/RESTORE-ORDER.md: ordem gerenciada/IDs/MP statics.
- artifacts/save-resume-investigation/native-world/FINDINGS.md: roots, teardown, MemoryDB, threads, callbacks.
- artifacts/save-resume-investigation/native-yield/ROUTE-RESUME.md: fluxo de rota completo e registro extraido do jogo.
- artifacts/save-resume-investigation/scheduler-envelope/FINDINGS.md: vtable e fases do simulador, limites de fence.
- artifacts/save-resume-investigation/memory-resource-db/README.md e RESOURCE-TRANSPORT.md: contrato memory-only e enumeracao.
- artifacts/save-resume-investigation/LIVE-STATE-CUTOVER.md: proposta, nao implementada. Captura gerenciada+nativa+recursos+protocolo na mesma epoca; reconstruir antes de liberar tarefas. Nao remover stopLiveActionsForJoin isoladamente.

## Trabalho em preparacao quando usuario pediu parar

Nota cronologica do trabalho em preparacao antes da prova de 16/11: o EXPORT estava compilado, mas ainda nao tinha sido executado. **Essa pendencia especifica foi superada** pelo teste de exportacao/importacao entre processos descrito no inicio deste documento e em `artifacts/save-resume-investigation/memory-resource-db/RESOURCE-TRANSPORT.md`. A prova continua limitada a uma `MemoryDB` privada de tres recursos; o snapshot atomico do mundo, a religacao ao grafo vivo e a entrada tardia permanecem pendentes. Antes de reutilizar variantes de diagnostico, conferir arquivos, receipts e manager atuais.

Ultimas descobertas do agente native_world, talvez ainda nao incorporadas em FINDINGS:

- Inventory tem7 listeners. Root callback+1C e no-op9E7310 para6; restante5F0390 so trabalha se begin=false E world+45=false E root=globalLayer. Em sharedmode necessario+45=1, todos rootcallbacks sao no-ops. Nao sao fence.
- Outer post5F0360 chama5EFD60 quando sharedmode=true; era o proximo callee a analisar. Outer pre5ED380 limpa flags por entrada+14 e manager+114. Outros pre9B1B70/9DC310/D4EDA0 copiam recursos eC62220 escreve metadata.
- ScriptIO contexto +FC769CB0 chama funcao gerenciada nome string1007830 via simulator+138; +108769F80 usa string1007860. Resolver nomes/lifecycle para fechar preparacao/finalizacao SACS.
- C61DC0 eC62860 sao bool __thiscall(world,ownerDB,byteOrder), RET8. Nao chamar ainda: requer modo compartilhado, callbacks externos, recursos alterados de world+84 e flushes. So MemoryDB nao garante captura completa/segura.
- SACS PreSave nao tem rollback/PostSave simetrico garantido. NRaas IPostSave e alarm diferido; nao importar comportamento automaticamente.

## Ferramentas parent e limpeza

tools/run-task-resume-probe.js: launcher /2 isolado, portas49649/49647/49648, savehashes antes/depois, archives. --stable instala preloader APOS preflight normal e restaura observer no finally.
tools/manage-task-resume-probe.js: variants census,routerebind/routerebindasi,nativedb/nativedbasi adicionados; gamesclosed guard, SHA receipts e remocao so propria.
tools/archive-native-probe-log.js: kinds routerebind e nativedb adicionados; arquiva/verifica/remove log exato com receipt.
tools/build-gohome-yield-census.js e validate-gohome-yield-census.js: prova ja concluida.
tools/read-live-persistence-inventory.frida.js e extract-live-persistence-inventory.js: inventario REA concluido, limitado ao runtime citado.

No encerramento de 16/11, nao havia jogos abertos; o observer de producao estava instalado e matching, e nenhum diagnostico novo permanecia instalado. Essas observacoes descrevem aquela data e devem ser verificadas de novo antes de qualquer teste solicitado.
