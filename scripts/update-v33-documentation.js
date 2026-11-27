const fs = require('node:fs');
const path = require('node:path');
const file = path.resolve(__dirname, '../SINCRONIZACAO-E-MUNDO-MORTO.md');
let doc = fs.readFileSync(file, 'utf8');
doc = doc.replace('mundo sem NPCs — v31', 'mundo sem NPCs — v33')
  .replace('A v31 mantém', 'A v33 mantém')
  .replace(/TS3-EVENT-RELAY\/[345]/g, 'TS3-EVENT-RELAY/6')
  .replace('O relay /5 permite', 'O relay /6 permite')
  .replace(/TS3IW[12]/g, 'TS3IW3');
const arrival = 'Todos chegam ao mesmo lote, mantendo famílias e residências individuais. ';
while (doc.includes(arrival + arrival)) doc = doc.replace(arrival + arrival, arrival);
if (!doc.includes(arrival)) doc = doc.replace('O launcher atual abre dois jogadores locais;', arrival + 'O launcher atual abre dois jogadores locais;');
const marker = '## Mundo e configurações comuns';
const section = `## Estado local de execução e cancelamento

O schema TS3IW3 distingue dados da escolha do jogador dos recursos criados pela factory do TS3. A definição completa, SelectedObjects, isca, destino, hit e demais valores suportados continuam no comando. Stage, delegates da instância, rotas, state machines, posturas, efeitos e outros recursos de execução permanecem pertencentes à factory local; copiar esses recursos sobrescrevia etapas locais e impedia até a captura de pesca e aulas em rabbit holes. O filtro é por tipo de campo e aplica-se à hierarquia de interações; não há uma lista exclusiva dessas duas ações. Um alias da definição principal, como mDef, conserva o valor reconstruído localmente. Referências de definição distintas ainda exigem suporte explícito, sem descartar escolhas silenciosamente.

O ciclo de vida acompanha o grupo local e membros ligados por LinkedInteractionInstance. A conclusão de um membro não encerra o comando enquanto houver continuações na fila, em execução ou em transição. QueueChanged identifica o clique pela flag UserCanceled, sem confundir HigherPriorityNext com cancelamento do jogador. O receptor para os membros comprovados do grupo e mantém o registro para descendentes tardios. O relay /5 permite que cancelamento explícito prevaleça sobre uma conclusão já publicada. A conclusão do dono também encerra a reprodução restante daquele grupo com Finished, sem produzir um novo cancelamento de usuário.

Durante uma ação manual, snapshots de posição não substituem a execução da interação por saltos de posição. Uma captura não suportada fica registrada como rejeição no log e acompanha o término local. Essa proteção evita mascarar uma falha de compatibilidade como movimento reproduzido.

`;
if (!doc.includes('## Estado local de execução e cancelamento')) doc = doc.replace(marker, section + marker);
if (!doc.includes('node .\\tools\\check-factory-state-codec.js'))
  doc = doc.replace('node .\\tools\\check-interaction-wire-codec.js', 'node .\\tools\\check-interaction-wire-codec.js\nnode .\\tools\\check-factory-state-codec.js\nnode .\\tools\\test-action-lifecycle.js');
fs.writeFileSync(file, doc, 'utf8');
if (fs.readFileSync(file, 'utf8') !== doc) throw Error('Falha ao verificar documento v33');
