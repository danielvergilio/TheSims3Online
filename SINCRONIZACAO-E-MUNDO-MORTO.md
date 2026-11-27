<!-- project-agility-rule -->
Regra permanente: agir com agilidade, evitar overengineering, reutilizar o existente e validar de forma focada; aprofundar com REA/Ghidra apenas quando necessário. Consulte AGENTS.md e NRAAS-CONSULTA.md na raiz do projeto.

# Sincronização e mundo sem NPCs — v33

A v33 mantém um relay central e recebe ações de qualquer jogador registrado, distribuindo cada comando aos demais jogadores conectados. O host do jogo continua sendo único; conectar primeiro não dá exclusividade de envio de ações. Cada jogador controla seu próprio Sim, em uma família individual, e a seleção remota não troca a família ativa de outra janela. Todos chegam ao mesmo lote, mantendo famílias e residências individuais. O launcher atual abre dois jogadores locais; os testes do relay exercitam três clientes.

## Comandos e aplicação no jogo

O relay de eventos responde `TS3-EVENT-RELAY/6` ao `PING`. A ponte nativa recebe e envia eventos nos dois sentidos; o mod os aplica em tarefas serializadas do simulador, agendadas pela interface e por um alarme de contingência. A aplicação não depende mais somente de um alarme de um minuto do jogo. O dono de um Sim publica seus comandos e posições; o relay entrega aos outros clientes, sem eco para o remetente. ACK do transporte confirma recebimento, enquanto os logs `rich command applied` e `rich command rejected` registram o resultado da aplicação.

O comando usa um payload ASCII versionado (`TS3IW3`) em `actions/<sim lógico>-<interaction id>.wire`, dentro da pasta compartilhada da sessão. O anúncio no relay identifica o payload e seu checksum FNV-1a de 64 bits, conferido antes da aplicação. [InteractionWireCodec.cs](probe/InteractionWireCodec.cs) conserva definição e fingerprint, prioridade, flags, alvo, hit de clique, destino, objetos escolhidos e campos da interação suportados pelo codec. Tipos CLR, structs EA e classes passivas elegíveis são reconstruídos a partir dos metadados instalados; referências a Sims, descrições, objetos e relacionamentos são mapeadas para as instâncias locais. O grafo tipado preserva referências compartilhadas e ciclos. Os limites incluem 1 MiB por payload, profundidade 12, 4.096 elementos por coleção e 32.768 nós; tipos, campos ou valores não suportados geram uma razão explícita no log.

Somente o comando original marcado `UserDirected` cruza a rede. `SocialInteractionB` e continuações geradas pelo motor são filtrados na captura e na recepção, pois cada instância produz sua contraparte ao executar a ação original. Isso evita tratar a resposta secundária de uma conversa como outro comando do jogador. A aplicação compara a definição com os dados capturados e registra falhas de resolução ou enfileiramento; não há garantia de compatibilidade universal com toda interação, expansão ou mod sem teste específico.

## Estado local de execução e cancelamento

O schema TS3IW3 distingue dados da escolha do jogador dos recursos criados pela factory do TS3. A definição completa, SelectedObjects, isca, destino, hit e demais valores suportados continuam no comando. Stage, delegates da instância, rotas, state machines, posturas, efeitos e outros recursos de execução permanecem pertencentes à factory local; copiar esses recursos sobrescrevia etapas locais e impedia até a captura de pesca e aulas em rabbit holes. O filtro é por tipo de campo e aplica-se à hierarquia de interações; não há uma lista exclusiva dessas duas ações. Um alias da definição principal, como mDef, conserva o valor reconstruído localmente. Referências de definição distintas ainda exigem suporte explícito, sem descartar escolhas silenciosamente.

O ciclo de vida acompanha o grupo local e membros ligados por LinkedInteractionInstance. A conclusão de um membro não encerra o comando enquanto houver continuações na fila, em execução ou em transição. QueueChanged identifica o clique pela flag UserCanceled, sem confundir HigherPriorityNext com cancelamento do jogador. O receptor para os membros comprovados do grupo e mantém o registro para descendentes tardios. O relay /6 permite que cancelamento explícito prevaleça sobre uma conclusão já publicada. A conclusão do dono também encerra a reprodução restante daquele grupo com Finished, sem produzir um novo cancelamento de usuário.

Durante uma ação manual, snapshots de posição não substituem a execução da interação por saltos de posição. Uma captura não suportada fica registrada como rejeição no log e acompanha o término local. Essa proteção evita mascarar uma falha de compatibilidade como movimento reproduzido.

## Mundo e configurações comuns

[PlayerStateMonitor.cs](probe/PlayerStateMonitor.cs) confere posição, direção, lote e roupa quando o Sim está livre. O dono publica três frames A0/A1/A2 com a mesma sequência; a réplica aplica somente o envelope completo. Filas, execução, transição, rota, veículos e grupos ativos bloqueiam correções. Novas ações e TTL invalidam envelopes antigos. Categoria e índice de roupa devem existir no pacote local, e a troca usa SwitchToOutfitWithoutSpin. A publicação é periódica a cada 20 pumps; não há promessa de tempo de parede fixo sob qualquer carga do jogo.

[PlayerPresentationPolicy.cs](probe/PlayerPresentationPolicy.cs) bloqueia balões EA e suprime idles únicos/faciais, olhares e overlays espontâneos quando os jogadores estão livres. Os controles necessários são restaurados antes de comandos/rotas e liberados no encerramento. A respiração neutra da postura EA é preservada; a política não congela o ator nem destrói sua state machine. O texto do chat do mod permanece disponível.

As referências a lotes usam mundo e LotId persistente; o terreno usa o singleton local. Um telefone pessoal usa o dono lógico e o tipo concreto, exigindo unicidade no inventário. IDs temporários desses objetos não são presumidos iguais entre processos. Não se resolve um objeto ausente apenas pela proximidade.

Falhas reais do mod acionam [SessionFailure.cs](probe/SessionFailure.cs): registro do motivo, interrupção da replicação, alerta do Windows e encerramento da instância após confirmação. A janela da cena ainda ausente durante carregamento é uma espera normal: o simulador continua e repete a inscrição de UI quando ela existe. A notificação fatal usa um canal nativo independente do IO de arquivos.

[DeadWorld.cs](probe/DeadWorld.cs) mantém apenas as descrições presentes no registro dos jogadores. Bebês, pets ou NPCs que apareçam depois não herdam a permissão por estarem na mesma família. O sweep remove descrições e atores não autorizados em batches, encerra serviços e roles, cancela fontes de pets, festas NPC, aliens, feriados e tráfego gerado, e verifica novamente o mundo. Famílias especiais vazias podem permanecer como estruturas técnicas referenciadas pelo motor, sem habitantes; os logs as separam de famílias de jogadores e de famílias não autorizadas. Não se aplica `Situation.Exit()` indiscriminadamente, pois situações também sustentam interações sociais dos jogadores.

O preflight e [SessionPolicy.cs](probe/SessionPolicy.cs) aplicam os mesmos valores de gameplay: autonomia de Sims e pets em `OffForAllSims`, história EA desativada, envelhecimento desativado, população de pets/celebridades desativada, chuva/neve/granizo/neblina desligados, somente verão e lua nova fixa, fase 4, sem ciclo lunar automático. `SimWhileMinimized=1` e o argumento nativo `-SimWhileMinimized:true` mantêm a simulação em segundo plano. [SessionClock.cs](probe/SessionClock.cs) trava a velocidade Normal e impede mudanças pelos controles do jogador, respeitando bloqueios transitórios do motor durante carregamentos ou diálogos. Essa trava não realinha todos os relógios e alarmes internos do TS3.

[SessionRestrictions.cs](probe/SessionRestrictions.cs) desabilita construir/comprar no HUD e nos lotes, testing cheats e MovieMaker cheats, reaplica a política após alterações de opções e cancela uma abertura residual do console. A camada nativa também consome F2/F3 e Ctrl+Shift+C antes de chegarem ao motor. Comandos internos usados pelo mod continuam disponíveis para o próprio fluxo do jogo. Esses controles não demonstram determinismo completo de todos os sistemas do motor nem sincronização geral de construção, paredes e pisos.

## Preservação do save e operação

O [launcher](tools/start-two-games.js) executa o preflight nos dois perfis, com backups exclusivos de `Options.ini` antes de alterações e validação posterior. Por padrão, [session-save.js](tools/session-save.js) clona o mesmo save base para cada perfil, gera um nome de sessão e grava `save-manifest.json`; o save original fica preservado. O mundo é limpo nas cópias em execução e o mod não salva automaticamente. O [instalador](tools/install-player-spawn.js) exige os jogos fechados, preserva pacote/cache/ponte/overlay anteriores e confere os hashes das cópias. O atalho continua sendo [Iniciar-TS3-Multiplayer.cmd](Iniciar-TS3-Multiplayer.cmd).

Com os jogos fechados, a partir da raiz do projeto:

```powershell
.\native\build_ring_bridge.cmd test
.\native\build_chat_overlay.cmd
node .\tools\build-player-spawn-package.js
node .\tools\install-player-spawn.js
node .\tools\session-policy.test.js
node .\tools\session-save.test.js
node .\tools\game-startup.test.js
node .\tools\test-event-relay.js
node .\tools\test-chat-relay.js
node .\tools\check-interaction-wire-codec.js
node .\tools\check-factory-state-codec.js
node .\tools\test-action-lifecycle.js
node .\tools\test-wire-lifecycle.js
node .\tools\test-session-failure.js
node .\tools\test-player-state-monitor.js
node .\tools\validate-player-presentation.js
node .\tools\check-world-reference-codec.js
node .\scripts\test-player-spawn.js --pair
```

## Histórico da validação v31

O recibo e os limites da versão atual ficam em [VALIDACAO-V33.md](VALIDACAO-V33.md), gerado após a conferência da sessão instalada. O texto abaixo preserva a evidência inicial da v31.

No primeiro teste real da v31, em 30/10/2026, a sessão [1793408336261-842f9a92-4c41-4dd1-9b90-f102f7eb2e3a](artifacts/player-sessions/1793408336261-842f9a92-4c41-4dd1-9b90-f102f7eb2e3a/test.json) registrou dois jogadores, nenhum Sim/descrição não autorizado, 25 serviços desligados e `invariant=True` nas duas instâncias. Os logs também confirmaram autonomia, história, envelhecimento, clima/fase lunar e velocidade Normal travada. O autoteste do codec passou para primitivas, floats, Unicode, structs EA, coleções tipadas, referências compartilhadas, ciclos e alocação de classe passiva. `SocialInteractionA` e `GoHere` originados no host foram aplicados no convidado. Esse teste expôs uma tentativa de replicar a contraparte social B; a filtragem do comando original está sendo corrigida e verificada. **A validação final bidirecional ainda está pendente de registro:** esse primeiro teste não comprova, sozinho, a aplicação de todas as ações do convidado no host.

Recibo da validação final: **pendente**. Deve identificar a sessão/versão instalada, registrar comando e aplicação nos dois sentidos, cancelamentos, ausência de eco e os contadores do sweep após as interações. Logs operacionais: `TS3MultiplayerObservation.log` em cada perfil, `relay.log` na sessão de teste e `%TEMP%/TS3RingBridge-<PID>.log`. Consulte também [SPAWN-DE-JOGADORES.md](SPAWN-DE-JOGADORES.md) e [SESSION-POLICY.md](SESSION-POLICY.md).
