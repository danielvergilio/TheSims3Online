<!-- project-agility-rule -->
Regra permanente: agilidade sem overengineering, solução direta e validação focada. Consultar AGENTS.md e NRAAS-CONSULTA.md.

# Teste real v35 — resultado da rodada

Autorizado pelo usuário em 01/11/2026. Duas instâncias locais em cópias descartáveis do save; nenhum salvamento do original.

## Falhas encontradas e correções

1. O convidado enviava snapshot de dinheiro antes do primeiro anúncio D0. O relay recusava corretamente o dono ainda não registrado. Corrigido no publisher: frames owner-only só entram no FIFO depois do D0 local. Teste do corpo de produção passou 22 verificações. Acrescentado motivo explícito de rejeição no log do relay.
2. O chat mostrava IDs de frames internos e escondia avisos úteis. Corrigida a filtragem dos snapshots técnicos; preservados mensagens, roster e presença.
3. Uma importação de inventário falhou para Umbrella. Diagnóstico comprovou ausência do objeto nativo, não apenas proxy atrasada. Corrigido o ciclo de vida da store original criada por HouseholdContents: ela permanece viva até terminar a exportação/cópia. A quinta tentativa aplicou Umbrella, Parasol e Laptop em ambos os sentidos, inclusive novas gerações. Esperar por proxy não resolveu o caso e não é considerado sua correção.
4. Owner2/Finished interrompia GoHere remoto antes de chegar ao destino. Sucesso passou a ser recibo; a réplica conclui naturalmente e só então libera locks. Falha3/cancel4 continuam imediatos, inclusive depois desse recibo. Testes do lifecycle foram ampliados para40cenários/142verificações.
5. A espera por RNG de planejamento local gerava streams que a origem não produzia. Roteamento local foi separado do RNG compartilhado; dois seletores comprovados de animação IdleManager receberam a mesma separação.
6. BeachTowel executa ramos diferentes conforme IsSelectable: dono manual retornafalse em ShouldPutUpUmbrella/ShouldTurnOnStereo; réplica da outra família cai na chance de NPC. Um adaptador estrito replica somente esses dois resultados manuais comprovados, sem alterar seleção/famílias ou generalizar para toda postura.
7. O B0 do convidado era enviado, mas o host não o admitia enquanto outro Sim permanecia em postura de toalha. A segurança da troca de inventário agora se aplica ao dono/itens envolvidos; ações independentes não bloqueiam todos os jogadores. Locks incluem o dono atual de itens-alvo/selecionados, inclusive containers e itens retirados do parent durante Run.
8. A leitura de metadata RNG fazia yield entre consultar e inserir o stream no Dictionary; outra task podia criar a mesma chave. Corrigida reconsulta e validação após IO, preservando valores e sequências existentes.
9. O oitavo teste encontrou `Attempting to yield in a non-yielding context` dentro do hook síncrono de RNG. Corrigido com TS3RNG2-SplitMix64: origem e réplica calculam sequências iguais por sessão/raiz/ator/membro/ponto de chamada/índice. Não há espera, rede ou arquivo no hook. A função global permanece original fora dos contextos comprovados. Testes executaram2.048 resultados bit-idênticos com Sleep/IO proibidos.

## Evidência já confirmada

- Na segunda tentativa, host4380 importou Sim/inventário do convidado. Guest20896 importou o Sim host, mas recebeu fatal INVENTORY_SYNC ao importar seu inventário.
- Guest fatal: 12:01:20.012, horário local. Host registrou `player disconnected ... actor/description/household=disposed` às12:01:20.766: cerca de754ms depois. O sweep posterior permaneceu `invariant=True` com um jogador. O chat mostrou a saída.
- O host continuou publicando estado até12:03:59. Não houve fatal dele nos logs desse período; a janela de alerta do convidado era topmost e podia aparecer sobre a captura do host.
- Nome permanente sobre o Sim e alerta Windows de falha foram observados na UI. A posição relativa ao balão de chat ainda será testada com mensagem.

## Resultados adicionais confirmados

- Sétima tentativa: GoHere Guest5038 e réplicaHost5045 concluíram nas mesmas coordenadas, sem cancelamento; depois Host5046/Guest5039 e Guest5040/Host5047 também. Diferenças de conclusão de aproximadamente0,2–0,6s; os finais ocorreram pelo Run, sem usar o monitor para fingir execução.
- A socialGuest5041 começou A/B nas duas cópias, mas falhou pela corrida do Dictionary. Não conta como social concluída.
- Queda real do relay: processoNode21416 foi encerrado; host8416 registrou `NATIVE_RELAY_TIMEOUT` às12:36:28.944. AlertaWindows e seu texto/código foram confirmados visualmente e por UIA. A confirmação do botão estava fora do retângulo da janela de jogo usado pelo controlador; os processos foram encerrados explicitamente para reiniciar. Não declarar esse encerramento como cliqueOK comprovado.
- Ctrl+S no host não abriu salvamento ou diálogo; nome permanece visível com janela do chat oculta. Ícone nativo de jogador e hover com família/nome foram vistos no mapa. Não generalizar isso para todos os atalhos/ícones ou todas as duas instâncias sem teste correspondente.

## Escopo pendente

Social concluída após correções, cancelamento manual em ambos os sentidos, outros bloqueios por mouse/atalhos, chat sobre Sim e desconexão manual de uma instância saudável. Não tratar bootstrap ou transporte como validação de execução completa.

## Nona tentativa — validação final e entrega

Sessão `artifacts/player-sessions/1793549721148-89a5097b-f991-4176-8f7d-816a624dc0f1`, host8324/convidado24388. Ambos carregaram TS3RNG2-SplitMix64. Pacote instalado nos dois perfis: SHA-256 `542b9313d55f75471a86adee318fdf9af3ae5150c29d7c46044c48a586e8500a`.

- Social iniciada pelo convidado5038: A/B completaram na origem13:17:33.713/.714 e réplicas13:17:34.440/.451; mesmas posições finais e sem cancelamento.
- Social iniciada pelo host5051: A/B completaram na origem13:17:48.158/.169 e réplicas13:17:48.201/.203; mesmas posições e sem cancelamento.
- BeachTowel5053 completou nas duas cópias sem erro RNG; posicionamento local diferiu aproximadamente0,24m.
- WaterFight5047 do convidado executou Wait/Throw/Catch e continuações nas duas instâncias. Cancelamento do participante host às13:19:00.751 chegou ao convidado às13:19:00.856 (105ms), com stop-group de17 membros e cleanup de ambos.
- VisitCommunityLot do host5069 teleportou origem/réplica ao mesmo ponto e completou; comando do convidado5071 fez o mesmo no sentido inverso. CallOver5076 do convidado também completou A/B.
- Inventários foram aplicados e não houve fatal novo nesses fluxos. O usuário confirmou que funcionou e pediu o launcher para gravar; as duas instâncias foram mantidas abertas. Não foi feita desconexão manual adicional nessa sessão para preservar a gravação.

Os fluxos acima passaram; isso não valida universalmente todas as interações, escolhas UI, estados de relacionamento, outfits CAS, economia ou bloqueios possíveis. O encerramento por falha do relay e a remoção após queda foram confirmados nas tentativas anteriores. Outros atalhos/botões ainda não receberam sequência de teste controlado completa. O launcher manual é `Iniciar-TS3-Multiplayer.cmd`, que abre o segundo jogo após20s e usa cópias de sessão do save.

## Ajuste posterior — ícones piscando

Removido `RefreshTag` de cada pump quando o tag do jogador já existe. O IL confirma que essa chamada dispara `MapTagWin.Update`, que oculta/reconstrói/mostra o ícone e refaz seu vínculo ao objeto. A posição continua acompanhada nativamente por `WinAttachToObj`; o mod recria o tag somente quando necessário.

Compilação completa EA e sintaxe do launcher passaram. Pacote preparado SHA-256 `a336cfc5a0d052f5a704de58c4f7dd5fc3f3ad53581ed191a2b0fac0cf9b362c`. As instâncias da gravação foram preservadas; o launcher instalará esse pacote, com backup, na próxima abertura após fechar os jogos. Validação visual da correção depende dessa reinicialização.

## Janelas lado a lado com maximização

O posicionador `native/window_layout.cpp` agora habilita as bordas de redimensionamento e o botão Maximizar, e aplica o layout apenas uma vez por janela. As alterações manuais posteriores de tamanho/posição ficam sob controle do jogador. Compilação nativa passou; o helper anterior foi substituído sem encerrar os jogos e a UIA confirmou o botão Maximizar habilitado nas duas janelas atuais. O arquivo de início continua `Iniciar-TS3-Multiplayer.cmd`.

## Falha posterior — visita logo após cancelar pesca

Na execução manual host23744/convidado24164, o log do convidado registra FishHere5054 cancelado às13:42:53.003, cleanup às13:42:57.144 e VisitCommunityLot5056 rejeitado às13:42:57.337: `NETWORK_TRAVEL / travel actor is not free of another route/posture`. O guard era anterior ao Run da visita e não identificava qual condição falhou; não há prova no log de qual postura/rota permanecia ativa.

Corrigido o preparo dos três comandos de deslocamento cobertos: `ChildUtils.SetPosturePrecondition(...Standing...)` antes da avaliação da fila deixa o motor concluir a saída real da postura, inclusive sair da água. O guard continua impedindo teleporte durante postura/rota/veículo incompatível; se ainda bloquear, envia falha3 e para o grupo em todas as instâncias, sem encerrar a sessão. O log agora discrimina postura, Standing, routing, routingParent, RunningInteraction e TransitionInteraction.

Validação isolada:105 verificações de viagem e142 de lifecycle passaram; compilação contra as DLLs EA passou. Nenhum jogo foi aberto ou encerrado nesta correção. O novo pacote fica preparado para instalação automática pelo launcher após fechar as instâncias; o cenário pesca → cancelar → visitar lote ainda exige validação real.
