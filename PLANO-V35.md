<!-- project-agility-rule -->
Regra permanente: agir com agilidade, evitar overengineering, reutilizar o existente e validar de forma focada; aprofundar com REA/Ghidra apenas quando necessário. Consulte AGENTS.md e NRAAS-CONSULTA.md na raiz do projeto.

# Ordem de execução — proteção e estado multiplayer

Regra de trabalho: agilidade sem overengineering; solução direta, reaproveitamento do código existente e validação proporcional à mudança.

Jogo fechado. Rede atual local; o usuário esclareceu que VPS será configurada futuramente.

## Pedidos agrupados

| Ordem | Frente | Pedidos relacionados | Situação inicial / ação |
| --- | --- | --- | --- |
| 1 | Referência e organização | Regra permanente, baixar/mapear NRaas, guia de consulta e memória | Registrar em AGENTS/documentação/memória; árvore completa local e análise dos caminhos relevantes |
| 2 | Saúde da sessão | Ping, servidor sem resposta, conexão interrompida | Heartbeat com resposta e prazo; reutilizar alerta Windows/encerramento existentes |
| 2 | Presença | Jogador desconectado deve desaparecer e ser destruído; mensagem aos demais | Notificação confiável de saída, remover Sim/família e estado associado, impedir recriação por anúncio antigo |
| 3 | Proteção da UI | Salvar, salvar como, menu principal, editar cidade e opções que trocam o mundo | Bloquear os pontos de entrada antes da ação |
| 3 | Proteção da UI | Celulares/smartphones e dialogs/modais que pausam | Remover/rejeitar interações de telefone e impedir UI modal durante a sessão |
| 3 | Mundo controlado | Eventos aleatórios | Desativar produtores concretos sem bloquear as ações manuais multiplayer; registrar os limites |
| 3 | Estado dos Sims | Envelhecimento e needs em 100% | Confirmar aging já desativado; manter motivos e decay travados |
| 4 | Estado replicado | Dinheiro | Espelhar fundos da família exclusiva de cada jogador com autoridade definida |
| 4 | Estado replicado | Relationships | Autoridade única para cada relação e atualização sem ciclos de replay |
| 4 | Estado replicado | Outfits | Revisar monitor existente; corrigir lacunas comprovadas |
| 4 | Integridade das ações | Falha/cancelamento em qualquer instância deve parar em todas | Revisar lifecycle existente e corrigir cancelamentos de participantes/réplicas |
| 5 | Identificação visual | Nome permanente acima do Sim sem colidir com chat | Mesmo nome da presença/chat; região própria abaixo do balão |
| 5 | Identificação visual | Ícones nativos no mapa | Tags dos jogadores mantidas enquanto conectados e removidas na saída |
| 6 | Entrega | Integração e validação | Compilar contra DLLs EA, testes focados, empacotar/instalar com backup, sem abrir o jogo |

As frentes 2, 3 e 4 podem avançar em paralelo após o mapa de referências. Identificação visual depende do vínculo entre nome, sessão e Sim. A integração final depende das APIs dessas frentes.

## Critérios de fechamento

- Cada pedido terá resultado ou limitação concreta, sem afirmar suporte universal com base apenas em compilação.
- Nenhum teste inicia TS3/TS3W.
- O guia NRaas guarda caminhos e evidência reutilizável; a cópia externa não é modificada.

## Fechamento

Frentes integradas na v35, compiladas e instaladas nos dois perfis, com hashes e relay conferidos e sem abrir o jogo. Resultado de cada pedido, testes e limites de cobertura estão em [VALIDACAO-V35.md](VALIDACAO-V35.md). O guia NRaas mapeia toda a árvore e identifica as fontes relevantes lidas; não declara uma auditoria linha por linha de todo o repositório.
