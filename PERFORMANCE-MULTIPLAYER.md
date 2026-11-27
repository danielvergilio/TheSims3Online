<!-- project-agility-rule -->
Regra permanente: agilidade sem overengineering, reutilizar o existente e validar de forma focada. Consultar AGENTS.md e NRAAS-CONSULTA.md.

# Desempenho do multiplayer

Rodada de 01/11/2026. Foram revisados os caminhos de filas/interacoes, inventario, recuperacao, monitores de simulacao, relays, arquivos de rede e logs nativos. Foram mantidas as cadencias de verificacao, os guards de seguranca e o protocolo. Nenhum jogo foi aberto nesta rodada: as medidas abaixo sao de fixtures CLR, Node e arquivos reais do Windows, sem conclusao sobre FPS ou tempo total de uma partida.

## Mudancas aplicadas

| Frente | Mudanca | Evidencia antes → depois |
| --- | --- | --- |
| Interacoes | `NetworkLifecycle.IsWireMemberPresent` consulta Running/Transition e a fila viva diretamente, sem criar/deduplicar uma lista em cada consulta. | 10 mil consultas/64 entradas: membro em execucao, 640 mil visitas → 0; membro enfileirado, 20,8 milhoes de comparacoes → 640 mil. Caso enfileirado: 96,659 → 9,525 ms. |
| Inventario | Reutiliza os metadados `FieldInfo[]` por tipo; continua lendo os valores e colecoes atuais em cada verificacao. Cache limpo no encerramento. | 100 mil consultas, mediana de 3 rodadas: 43,238 → 24,778 ms. |
| Recuperacao | Verifica confirmacao pendente/timer antes de inspecionar filas, posturas e inventario quando nenhum checkpoint esta devido. | 10 mil pumps com confirmacao pendente ou timer quente: 20 mil inspecoes → 0 em cada caso. Readiness imediato e guards antes/depois do export preservados. |
| Integridade de rede | FNV-1a64 usa aritmetica de 32 bits no loop, mantendo exatamente os code units UTF-16 do protocolo. | 2 Mi unidades ASCII: 9,502 → 5,915 ms; UTF-16: 10,161 → 5,697 ms. 2.033 verificacoes de paridade. |
| Chat/presenca | Codifica o broadcast uma vez por mensagem; reutiliza a tabela de rotulos e o pacote PLAYER enquanto Sim/nome forem iguais. | 20 mil eventos/2 destinos: 60 mil codificacoes → 20 mil, mesmas 40 mil entregas; 41,127 → 13,573 ms. |
| Logs nativos | Abre o arquivo uma vez por drenagem de ate 64 entradas e reutiliza o buffer UTF-8. Cada entrada continua sendo gravada e confirmada individualmente. | 1.920 mensagens por amostra: 1.920 aberturas → 30; mediana de 3 amostras, 198,471 → 10,005 ms. |
| Download do mundo | Leitura de arquivo assincrona, com nova verificacao de identidade/token/sala depois da espera e SHA/tamanho antes da entrega. | 12 PONGs chegaram durante uma leitura artificialmente retida; leitura pendente nao bloqueia o heartbeat. Credencial revogada e arquivo alterado foram recusados. |

Os tempos dependem da maquina e da carga. As contagens de operacoes e os testes de equivalencia sustentam as mudancas; os fatores de aceleracao nao representam o desempenho global do jogo.

Autonomia, apresentacao, icones do mapa, estado dos Sims e limpeza do mundo foram revisados. Nao se reduziram as frequencias desses monitores, nem se passou a reutilizar valores mutaveis de inventario/fila. O keepalive dos recursos nativos importados e as verificacoes transacionais continuam presentes. A varredura historica de tombstones e a leitura TCP nativa sao candidatos futuros que exigem mudancas adicionais de ciclo de vida; ficaram fora desta rodada.

## Validacao

- Servidor: 586 verificacoes de sincronizacao, recuperacao, coordenacao, integridade e bootstrap.
- Lifecycle: 187 verificacoes existentes e 15 novas de presenca/equivalencia.
- Inventario: guards 33, codec 60, readiness 16, digest 8, divergencias 19; recuperacao 37.
- Hash: 2.033 paridades, incluindo todos os 65.536 code units UTF-16, surrogates, 20 wires e 7 grafos reais.
- Logs: 13 verificacoes de ordem/UTF-8, prefixo gravado, retry, falha de abertura, wrap dos contadores e ring vazio.
- Download responsivo: 16 verificacoes com HTTP/TCP reais e leitura de disco retida.
- Bridge compilada com testes de contratos e 28 verificacoes de perfil isolado. Transporte nativo: 83 verificacoes; 54 heartbeats durante upload lento.
- Perfis limpos: 12 verificacoes reais de JOIN/download; launcher de recuperacao: 35. Baseline real: 5 arquivos/26.275.311 bytes entregues separadamente para cada cliente, 12 verificacoes.
- Pacote completo recompilado contra as DLLs EA. Nenhum processo TS3 foi iniciado por esses testes.

Recibos: `artifacts/performance-native-logs.json`, `wire-presence-performance.json`, `performance-wire-hash.json`, `performance-chat-broadcast.json`, `performance-inventory-reference.txt`, `performance-player-recovery-before.txt`, `performance-player-recovery.txt` e `network-baseline-verification.json`. Copias anteriores para revisao estao em `artifacts/performance-before-20261101`.

Comandos focados para repetir as medicoes:

```powershell
node .\tools\test-wire-presence-performance.js
node .\tools\test-inventory-commit-safety.js --benchmark
node .\tools\test-player-recovery.js --benchmark
node .\tools\bench-wire-hash.js
node .\tools\bench-chat-broadcast.js
node .\tools\test-native-log-performance.js
node .\tools\test-world-download-responsiveness.js
```

## Arquivos preparados

- Pacote: `d3025189852617f75f135912b941ec286d195ddd6554194fba516bfbf88115dd`.
- Bridge: `79bfcd53ce8ab4c54b1386e16e21bbf90f5a8893829f8b6ad39ea13e7aa9fa85`.
- Overlay: `eaa6885fb73e26cd2ac399d23c11f77d9e4e5d58950ee864aa05cc2834797061`.

`artifacts/player-package-update.pending` prepara a instalacao pelo proximo inicio oficial. O teste de duas instancias no mesmo PC continua usando servidor, perfis temporarios e caches separados. Como o pacote/bridge mudaram desde a sala anterior, a primeira validacao desta compilacao deve usar `Nova-Partida-Multiplayer.cmd`; o handshake recusa recuperar checkpoints de componentes incompativeis. A sincronizacao real no TS3 com protocolo /2, politica base-only e estas otimizacoes continua pendente de teste em jogo.
