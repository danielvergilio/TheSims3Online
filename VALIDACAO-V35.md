<!-- project-agility-rule -->
Regra permanente: agir com agilidade, evitar overengineering, reutilizar o existente e validar de forma focada; aprofundar com REA/Ghidra apenas quando necessário. Consulte AGENTS.md e NRAAS-CONSULTA.md na raiz do projeto.

# Multiplayer v35 — resultado e limites

Atualização posterior: o usuário autorizou testes no jogo. Foram encontradas e corrigidas regressões de bootstrap, inventário, lifecycle e RNG; a nona rodada confirmou ações sociais, deslocamentos, viagens e cancelamento em duas instâncias. O resultado atual e o hash instalado estão em [TESTE-REAL-V35.md](TESTE-REAL-V35.md). As verificações offline abaixo descrevem a primeira entrega, anterior a esses testes reais.

Regra permanente: agilidade sem overengineering, reutilização do código existente e validação focada. Plano: [PLANO-V35.md](PLANO-V35.md). Referência: [NRAAS-CONSULTA.md](NRAAS-CONSULTA.md).

## Resultado por pedido

| Pedido | Implementação |
| --- | --- |
| Detectar servidor/conexão sem resposta | Heartbeat com nonce a cada 1s, deadline de resposta de 3s; TCP aberto sem resposta também falha. Reutiliza alerta Windows e encerramento. O relay é local; VPS ficou para o futuro. |
| Retirar jogador desconectado | Relay `/8` anuncia saída prioritária, imediatamente no fechamento do socket ou após 5s de silêncio. Réplicas cancelam grupos envolvidos e removem ator, descrição e família. Slot aposentado não reaparece por frames antigos. Não há reconexão automática de Sim no meio da sessão. |
| Avisar os demais | Console/chat publica o nome seguido de “foi desconectado/saiu”; remove o nome da lista visual. |
| Salvar/menu principal/Editar Cidade | `UIDisableSave` bloqueia o task EA antes do IO. Botão Puck, entradas de opções, opção pendente e Editar Cidade ficam desabilitados. Native overlay consome Ctrl+S, Ctrl+Shift+S, F5 e ESC, além dos atalhos de cheats/compra/construção anteriores. ESC ainda chega ao chat para liberar foco. |
| Celulares/smartphones | Interações das famílias Phone/PhoneCell/PhoneSmart e alvos IPhoneCell são rejeitados na captura, antes do Run e na réplica. Phones existentes recebem token de desativação; não são destruídos, pois seus IDs pertencem ao espelho de inventário. Serviço de chamadas é encerrado. |
| Outfits | Monitor A0/A1/A2 existente já transmite categoria e índice e reconcilia quando o Sim fica ocioso. Não foi substituído. Conteúdo CAS novo ou edição dos dados de um outfit não está coberto. |
| Eventos aleatórios | Mantém mundo morto/serviços/autonomia/story progression anteriores. Acrescenta bloqueio de chamadas aleatórias, oportunidades espontâneas e alarmes/chances de meteoros. O journal anterior continua diagnóstico; não é um veto universal de eventos. |
| Envelhecimento | Já desativado globalmente; reforçado por `SimDescription.AgingEnabled=false` para todos os jogadores em cada pump. |
| Dinheiro | Frame B2 com saldo/revisão, publicado somente pelo dono do Sim/família e autenticado no relay. Réplica usa setter absoluto EA sem emitir novamente o evento de dinheiro. |
| Protetor de interações | Falha real ou cancelamento de uma réplica publica failure3 e cancela o grupo em todas as cópias, inclusive depois de um sucesso2 antecipado. Continuações `HigherPriorityNext` e cleanup `Finished` não causam falso cancelamento. Falha estrutural do mod mantém o encerramento seguro anterior. |
| Nome acima do Sim | Projeção separada por jogador na ponte, nome recebido do roster de chat e desenhado abaixo do ponto de ancoragem; balão de chat cresce para cima. Nome permanece visível mesmo com janela de chat oculta. Antes do roster, usa “Jogador N”. |
| Ícones no mapa | `MapTag` EA próprio por jogador, AlwaysShow e filtros nativos; acompanha substituição do manager/ator e desaparece após destruição. Não muda famílias nem torna outro jogador controlável. |
| Dialogs/modais | Flag EA `EnableModalDialogs=false` impede os Show que a consultam antes de criar a UI/pausar. Modais ativos conhecidos são cancelados; PopupMenu tem bloqueios próprios porque não consulta essa flag. Alerta Windows fatal permanece disponível. |
| Needs | Necessidades reais no máximo com decay desligado; evita maximizar commodities internas cuja faixa saudável é outra. Estado reaplicado em cada pump e decay anterior restaurado no teardown. |
| Relationships | Host publica LTR e campos escalares da relação entre jogadores por B3 autenticado. Réplicas remapeiam A/B e atualizam UI sem repetir efeitos de ChangeState/SetLiking. |

## Validação

O jogo não foi aberto, anexado nem controlado. Compilação usa as DLLs reais extraídas e corlib do TS3. Testes executam fontes de produção com fixtures ou tipos EA sem executar APIs nativas do jogo.

- Ponte nativa: contratos anteriores, heartbeat responsivo/nonce incorreto/TCP sem resposta e tratamento fatal. Teste loopback comprova que o relay já recebe EOF antes de o alerta Windows aguardar confirmação, inclusive em falha gerenciada com conexão saudável.
- Relay: fanout/posse/revisões, saídas imediatas e por silêncio, prioridade sem quebrar DELACK em voo, cache B2/B3, frame de controle forjado e prevenção de ressurgimento.
- UI/eventos: 27 verificações dos módulos reais.
- Estado dos Sims: 24 verificações de schema, autoridade, revisões e orientação das relações, mais 30 do codec de referências.
- Lifecycle/callbacks/captura: 38 cenários, 113 verificações.
- Handler/pump/política de falha: 99 verificações, incluindo interrupção ao falhar cada módulo novo.
- Chat: nomes, roster inicial e para conexões tardias, UTF-8, presença e balões.
- Overlay: compilação nativa; posição visual dentro de uma sessão real não foi verificada nesta rodada.

Pacote `artifacts/TS3MultiplayerObservation-v35.package`; ponte e overlay devem acompanhar a mesma versão nos dois perfis. O instalador preserva backups e confere hashes. A verificação final fica em `artifacts/v35-installation-verification.json`.

Instalação concluída e conferida nos dois perfis; PING confirmou relay `/8` e chat `/1`, com o jogo fechado. Package SHA-256: `061bf780dde883cc58a99e330f78c6a07429490a778e78b666bef7860ed2395d`. Backup anterior: `artifacts/player-spawn-backups/1793544594954-5d8e9045-969b-41bc-8ed2-4d2207b484e4`.

## Limites concretos

- Não existe ainda veto universal para todo evento aleatório EA, Store ou mods externos. Não se pode cancelar todos os alarms/EventTracker indiscriminadamente: as próprias ações multiplayer dependem deles. Produtores adicionais exigem identificar o ponto anterior ao efeito.
- Modais construídos diretamente por classes/custom mods que não consultam a flag e não expõem um dos dialogs conhecidos ainda precisam de adaptação. A flag não prova ausência universal de pausa.
- Dinheiro e relações são aplicados em ociosidade para evitar duplicar débito ou alterar uma ação durante seu Run. Ações longas podem adiar a convergência.
- Relações sincronizam LTR e escalares; STC, genealogia, parceiro, conhecimento de traits e referências externas não são espelhados por esse snapshot.
- A remoção nativa de Sim/família, importadores, ícones e projeção gráfica só podem ser confirmados num teste real do jogo, que foi expressamente excluído desta rodada.
- A rede continua local e os packages de sessão ficam no diretório compartilhado do computador. O heartbeat não transforma o projeto numa solução multi-PC/VPS.
