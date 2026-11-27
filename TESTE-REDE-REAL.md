<!-- project-agility-rule -->
Regra permanente: agilidade sem overengineering, reutilizar o existente e validar de forma focada. Consultar AGENTS.md e NRAAS-CONSULTA.md.

# Teste real do fluxo pelo servidor — 01/11/2026

Teste autorizado pelo usuario, com duas instancias reais do TS3 no mesmo PC, caches exclusivos e transferencias pelo servidor HTTP/TCP. Sessao testada `6f3541de-7e1e-4459-bf94-2fa358797073`; jogadores1/2 nos processos4628/15964. Pacote `ccafea066d7a6303463a79bcd538e05d5ca41cfa1110811a3883dde99e2cafdc`, bridge `5a2f87092912b34b9c83513d485d5f25a17cb9be84bfc064999ba047982e362b`, overlay `eaa6885fb73e26cd2ac399d23c11f77d9e4e5d58950ee864aa05cc2834797061`.

## Ajuste encontrado na abertura

O servidor recusou corretamente o segundo JOIN por conteudo diferente entre os perfis. O perfil principal possuia `NoBuildSparkles.package` e `teste01.package`, ausentes no secundario. O launcher local agora adiciona conteudo ausente ao perfil de teste, preservando o principal e recusando arquivos conflitantes antes de copiar. O segundo inicio confirmou a preparacao idempotente. O teste isolado dessa preparacao passou8 verificacoes.

## Resultados confirmados

| Cenario | Evidencia |
| --- | --- |
| GoHere jogador2 → jogador1 | Root5038; origem confirmou commit15:06:45.396 antes de Run45.540; ambas concluiram naturalmente em `(969.3359,60.5277,1207.2710)` |
| GoHere jogador1 → jogador2 | Root5046; commit15:07:13.915 antes de Run14.058; ambas concluiram em `(965.6442,60.5277,1212.5120)` |
| Apresentacao amigavel jogador1 → jogador2 | Root5047; SocialA/B completaram na origem15:08:40.805/.818 e replicas41.163/.164, sem cancelamento |
| Conversa jogador2 → jogador1 | Root5046; SocialA/B completaram nas replicas15:09:48.399 e origem49.205/.206, sem cancelamento |
| Cancelamento pelo autor jogador1 | WaterFight5058 executou Wait/Throw/Catch nas duas copias; cancelamento15:11:22.861 chegou ao outro jogo22.975:114ms. Grupo de10membros e continuacoes posteriores foram encerrados |
| Cancelamento pelo participante jogador1 de acao criada pelo jogador2 | WaterFight5070 executou Wait/Throw/Catch nas duas copias; cancelamento15:13:36.795 chegou ao autor37.177:382ms. Grupo de30membros e continuacoes encerrados ate39.588 |
| Desconexao abrupta do jogador1 | Comando de encerramento do processo4628 iniciado às15:15:25.5778666; outro jogo removeu Sim, descricao e familia às25.963:aproximadamente0,39s apos o comando. Tag desapareceu e chat mostrou a saida |
| Sobrevivente sem host de jogador | Jogador2 permaneceu saudavel, com invariante1jogador/1familia/0NPC=True. Nova GoHere5104 recebeu commit15:16:05.217, iniciou05.358 e concluiu08.759 |

Nenhum FATAL na sessao testada. Foram registrados24commits de relacionamentos, com os dois jogadores atuando como relatores escolhidos pelo servidor. No encerramento da coleta havia1472artefatos no servidor, somando1.034.082bytes; operacoes nativas9/10 sem erros. Contagens de fetch incluem cache hits e nao representam downloads HTTP distintos.

Recibo congelado, sem credenciais: `artifacts/network-runtime-6f3541de-7e1e-4459-bf94-2fa358797073.json`. A manifestacao visual das acoes, o aviso de saida e o desaparecimento do tag foram observados pela UI; os logs confirmam Run/cleanup, sem usar apenas snapshots de posicao como prova de execucao.

## Estado entregue e limites

Apos o teste de queda, o sobrevivente foi encerrado e um novo par limpo foi aberto: processos21680/24196, sessao `d5ccebcc-84ad-459d-8714-4d1882d01caa`. O usuario confirmou que tudo funcionou. Os saves originais foram preservados; os jogos usam copias recebidas do servidor.

O teste valida os cenarios acima em dois processos reais com caches separados, no mesmo PC. Nao equivale a teste em duas maquinas fisicas, internet com latencia/perda, todas as interacoes existentes, persistencia apos reinicio do servidor ou simulacao integral do motor EA na VPS. Eventos/chat continuam exigindo protecao de transporte antes de exposicao publica.
