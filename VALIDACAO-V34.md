<!-- project-agility-rule -->
Regra permanente: agir com agilidade, evitar overengineering, reutilizar o existente e validar de forma focada; aprofundar com REA/Ghidra apenas quando necessário. Consulte AGENTS.md e NRAAS-CONSULTA.md na raiz do projeto.

# Multiplayer v34 — sincronização, inventários e viagens

Ajustes de 01/11/2026. Nenhuma instância de TS3/TS3W foi aberta, controlada ou anexada a depurador nesta rodada. A validação foi feita com as DLLs e IL extraídos, compilação e executáveis de teste isolados. Isso não comprova a operação dos importadores, efeitos e rotas dentro do jogo.

## Mudanças

- Decisões de `RandomGen`/`RandomUtil` dentro de ações multiplayer com origem comprovada são produzidas pelo dono do comando e consumidas nas réplicas com os mesmos bits e sequência. Não se altera o seed global. Continuações podem ser associadas pelo callback síncrono de inserção na fila, além de GroupId e links.
- O journal de eventos registra tipos derivados, campos escalares e raiz da interação, e compara contadores da origem e réplicas. Ele serve ao diagnóstico; o mod não dispara novamente o evento EA, o que duplicaria recompensas e efeitos.
- `Phone.CallChat` aguarda o destinatário escolhido durante a execução e transmite uma cópia da definição com essa escolha. Handsets temporários não são serializados como parâmetros de entrada.
- Inventários pessoais usam exportação/importação EA para preservar o estado persistido dos objetos, stacks, itens hidden e containers aninhados. Identidades estáveis continuam válidas após mudança de proprietário ou de ObjectId local. A instalação usa staging, verificação e rollback; não cria outras famílias.
- Cada comando fixa a revisão do inventário anterior à execução. Um snapshot posterior ao consumo não ultrapassa a ação que precisa do item. Pins são liberados em admissão, cancelamento e erro.
- `Terrain.GoHere` a partir de 80 metros usa teleporte com `repoTeleport` na saída e chegada. `VisitLot` e `VisitCommunityLot` para outro lote também usam teleporte. A origem escolhe um ponto routable por FGL e as réplicas recebem o mesmo plano. O Run original continua para concluir a abordagem e os comportamentos da visita; o planejamento dessas ações não reintroduz carros/táxi.
- Viagens remotas aguardam o plano antes de entrar na fila. Conclusão recebida antes da admissão não elimina a única execução da ação. Cancelamento durante a preparação impede `Run` pelo entry guard público da EA.
- Lifecycle de sucesso aguarda as decisões aleatórias pendentes. Cancelamento/falha não aguarda essa fila e elimina mensagens antigas de início/conclusão.
- Ponte nativa inclui fingerprint binário de arquivos (tamanho + FNV-1a64), usado para conferir packages de inventário na origem compartilhada e após cópia.

## Validação executada

| Verificação | Resultado |
| --- | --- |
| `native/build_ring_bridge.cmd test` | Ponte compilada e contratos nativos passaram; diálogos/encerramento usam stubs |
| `tools/test-network-inventory.js` | 60 verificações do codec, transação, rollback e barreira de revisões |
| `tools/check-inventory-reference-codec.js` | 30 verificações com tipos EA reais e corpos do codec de produção |
| `tools/test-interaction-decisions.js` | 47 verificações de autoridade, RNG, picker, causalidade e journal |
| `tools/test-network-travel.js` | 83 verificações das classes de viagem/rotas de produção |
| `tools/test-wire-lifecycle.js` | 35 cenários, 98 verificações do lifecycle, transporte e callbacks de produção |
| `tools/test-session-failure.js` | 77 verificações, incluindo falha em cada módulo novo e interrupção das etapas seguintes |
| `tools/test-event-relay.js`, `test-action-lifecycle.js`, `test-owner-sync-relay.js` | Fanout, posse, cancelamento, revisão, replay, reconexão e integridade de 64 bits passaram |
| `tools/test-player-state-monitor.js` | 29 cenários de regressão passaram |
| `tools/check-factory-state-codec.js`, `check-world-reference-codec.js` | 40 e 20 verificações com tipos EA passaram |
| `tools/validate-player-presentation.js`, `scripts/check-player-autonomy-policy.js` | Compilação e regressões de apresentação/autonomia passaram |
| `tools/session-policy.test.js`, `session-save.test.js` | 4 cenários de política e 1 de cópia isolada de save passaram |

As verificações de compilação dos módulos novos usam as referências extraídas da EA e a corlib do jogo. O pacote é `artifacts/TS3MultiplayerObservation-v34.package`, o codec de interação é `TS3IW4` e o relay de eventos usa protocolo `/7`. O pacote e a ponte nova foram instalados, com os dois perfis conferidos por hash. `tools/verify-v34-installation.js` confirmou o jogo fechado e o PING dos dois relays; os destinos e hashes completos estão em `artifacts/v34-installation-verification.json`.

- Package SHA-256: `11f3b67439022865bfede849dc8c2d5f0f21854fa94d988429f5911de3265783`.
- Ponte SHA-256: `1d02425018b2c4e62354d7c029d24efe83190c39130045132dee44fead4b2e6d`.
- Backup anterior à instalação: `artifacts/player-spawn-backups/1793543186993-57928d9a-b1df-47d6-9d32-be22430cd500`.

O código já estava todo fora do índice Git. Foi preservada uma cópia anterior das fontes de probe e ferramentas de integração em `artifacts/v34-baseline-1793540341163`, permitindo comparar estas alterações sem criar commit nem apagar mudanças anteriores.

## Limites da cobertura

Ainda não há prova de compatibilidade universal. A análise estática encontrou 5.444 chamadas RandomUtil/RandomGen e 194 ocorrências System.Random. O mecanismo geral não intercepta `System.Random` próprio de cada classe, aleatoriedade nativa de animações nem tasks sem raiz causal comprovada. Pickers tardios além do telefone ainda precisam de adaptação específica. O journal rastreia eventos; não transforma todos os eventos do mundo em estado replicado.

O inventário só pode espelhar os dados que cada objeto exporta pelo contrato EA. A troca é conservadora: aguarda os Sims registrados e objetos envolvidos ficarem ociosos. Ações simultâneas longas podem adiar snapshots e comandos dependentes de uma nova revisão. Packages imutáveis e cópias em Library ficam retidos para não apagar recursos ainda em leitura; não há coleta por ACK nesta versão.

O teleporte cobre o ator principal dos tipos acima. Acompanhantes de viagens em grupo e wrappers que escolhem o destino depois de iniciar exigem validação própria. FGL, efeitos e a importação nativa real permanecem pendentes de teste no jogo.

Detalhes e evidência de IL: [inventários](INVENTARIO-MULTIPLAYER.md) e [decisões/eventos](INTERACTION-DECISIONS-V34.md).
