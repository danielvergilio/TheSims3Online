<!-- project-agility-rule -->
Regra permanente: agir com agilidade, evitar overengineering, reutilizar o existente e validar de forma focada; aprofundar com REA/Ghidra apenas quando necessário. Consulte AGENTS.md e NRAAS-CONSULTA.md na raiz do projeto.

# Validação v33

Pacote instalado nos dois perfis: `6f3568a6a35bc02369ef45bc3380ebed4d93dafd40fb515534a2ba929be939dd`. Ponte nativa: `232af0fbe9a30b06241f3736086a4300865e87bd393a3c65b3308175cff9e14d`.

Sessão de execução: [1793413355424-831d74ed-201b-431d-8287-1324e3b04831](artifacts/player-sessions/1793413355424-831d74ed-201b-431d-8287-1324e3b04831/test.json). O save original permaneceu preservado; ambos os jogos usaram cópias de Sunset Valley.

## Resultado observado

Os dois jogadores foram criados e selecionados, em famílias separadas, com efeito de chegada no lote comum `650770286308919392`. Os pacotes importados correspondem exatamente aos exportados.

Os logs dos dois processos confirmaram autoteste do codec TS3IW3, referências de lote/terreno/telefone, velocidade Normal travada, autonomia e história desativadas, envelhecimento desativado, restrições de compra/construção/cheats e mundo restrito aos dois Sims registrados. O monitor publicou estado e a política visual registrou os dois jogadores, sem fatal durante a conferência.

## Mudanças

- O codec preserva recursos locais da factory: estágios, callbacks da instância, rotas, state machines, helpers de roupa e som. Parâmetros e escolhas continuam no payload.
- Lotes usam mundo e LotId persistente; o terreno usa o singleton local. Telefones pessoais usam dono lógico, tipo e unicidade no inventário.
- Cancelamento acompanha grupos e interações ligadas. HigherPriorityNext não é tratado como clique de cancelar. A conclusão de um objeto não encerra uma continuação viva.
- O monitor envia posição, direção, lote e roupa em três frames atômicos, com sequência. Somente o dono publica; somente réplicas livres de fila, rota, transição e locks aplicam correções. Estados antigos são descartados.
- Idles aleatórios, controles faciais, olhares e overlays espontâneos ficam suprimidos quando o Sim está livre. Balões EA ficam bloqueados; os controles necessários voltam antes dos comandos.
- Falhas do mod interrompem a replicação, registram código/motivo e pedem um alerta do Windows por canal independente de IO. Ao confirmar o alerta, somente a instância afetada é encerrada, sem salvamento automático.

## Verificação automatizada

- factory: 40 real EA assertions
- world/phone references: 20 real EA assertions
- lifecycle/capture/replay/failure: 20 scenarios
- failure/pump/policy/UI loading: 35 scenarios
- idle state monitor: 29 scenarios
- presentation: production policy harness
- native: dedicated fatal mailbox, watchdog and file/log contracts with stubbed alert/exit
- relay: three-client commands, lifecycle, state frames and ownership

O conjunto compila os arquivos de produção e usa os tipos reais das DLLs nos testes estruturais. Os cenários de monitor/política usam fixtures do motor para exercitar transições e falhas sem manipular a interface. O teste de UI extrai os métodos reais da inscrição: janela ainda ausente durante carregamento não falha e recebe inscrição posteriormente. O caminho de alerta Windows e encerramento após confirmação também foi observado em duas instâncias, com confirmação nos logs nativos; esta sessão final é a conferência de carregamento saudável.

## Limites atuais

Compatibilidade universal de execução ainda não está comprovada. O inventário examinou 22.201 tipos das três DLLs sem erro de resolução, incluindo 5.085 classes concretas de interação e 5.229 definições concretas. Ainda existem campos que exigem tratamento semântico e escolhas feitas depois do enqueue. Por exemplo, corrigir a identidade do telefone não replica, por si só, a escolha tardia do destinatário em Phone.CallChat.

O monitor não reconcilia durante ações. O cancelamento cobre GroupId e LinkedInteractionInstance; filhos independentes criados por AddNext sem vínculo explícito não recebem uma atribuição especulativa. A postura neutra do TS3 conserva sua respiração básica. Não há interceptação universal de animações arbitrárias de outros mods.

[Recibo JSON](artifacts/v33-validation.json) · [Inventário estrutural](artifacts/interaction-coverage-audit.json)
