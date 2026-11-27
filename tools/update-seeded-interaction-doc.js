const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const file = path.join(root, 'INTERACTION-DECISIONS-V34.md');
const backup = path.join(root, 'artifacts/INTERACTION-DECISIONS-before-seeded.md');
if (!fs.existsSync(backup)) fs.copyFileSync(file, backup);
fs.writeFileSync(file, `# Decisões e eventos — modelo síncrono v35

O RNG das ações multiplayer agora usa o modelo **TS3RNG2-SplitMix64 / seeded-synchronous**. Origem e réplica calculam a mesma sequência em memória. Não há publicação de draws, arquivos .rng, espera por pacotes ou Simulator.Sleep no hook IRandom.NextDouble. Esse modelo substitui o tape autoritativo anterior, que falhou no teste real quando uma chamada RNG ocorreu em contexto que não permite yield.

## Contrato atual

- O comando ainda pertence ao jogador de origem. Para RNG de gameplay dentro de uma raiz comprovada, todas as instâncias usam uma função determinística compartilhada; não se usa o RandomGen original nesse domínio.
- Start exige sPlayerSessionName já inicializado e calcula FNV-1a64 de \`TS3RNG2-SplitMix64|sessionName\`. Nenhum arquivo ou AppDomain é consultado para obter a seed.
- A seed de cada stream combina identidade da sessão, Sim lógico da raiz, ID original do comando, Sim lógico que executa o membro, tipo/ordinal do membro e callsite. IDs locais de objetos/interações e o papel host/convidado não entram na seed.
- Cada draw incrementa apenas o contador daquele stream. SplitMix64 faz operações UInt64 com overflow modular explícito; os 53 bits superiores são convertidos para double em [0,1).
- HasPendingInteractionDecisions sempre retorna false. Poll mantém instalação do provedor, rastreamento causal e limpeza; não envia draws.
- Pacotes antigos A9/AA/AB são incompatíveis e provocam RNG_PROTOCOL_MISMATCH explícito, sem ler metadados nem modificar o RNG. Todas as instâncias devem ser atualizadas juntas.
- O provedor original é preservado para chamadas fora da raiz multiplayer comprovada, helpers do próprio mod, planejamento de rota local e os dois seletores de animação local comprovados. A seed global do jogo permanece intacta.
- Instalação/restauração do wrapper usa a referência exata do provedor. Substituição por outro componente durante a sessão continua sendo erro de compatibilidade.

Em termos de implementação:

\`rootSeed = Mix64(sessionSeed XOR FNV64(rootSim + ":" + sourceCommand))\`

\`streamSeed = Mix64(rootSeed XOR FNV64(actor + tipo + memberOrdinal + callsite))\`

\`draw[n] = (Mix64(streamSeed + 0x9e3779b97f4a7c15 * n) >> 11) / 2^53\`

Os multiplicadores do mixer são 0xbf58476d1ce4e5b9 e 0x94d049bb133111eb; n começa em 1. O descriptor completo continua validado ao reutilizar uma chave, sem mascarar colisões, corrupção ou limites do registro.

## Contexto, partições e decisões tardias

O ator da ação é comprovado por Simulator.CurrentTask == Sim.ObjectId e pela associação da CurrentInteraction a uma raiz registrada. O registro mantém root/command/actor/tipo/ordinal. Helpers do mod são suprimidos por task, não por uma flag global que sobreviva a yield.

O callsite usa método e offset IL quando disponíveis. Sem offset, usa assinatura/pilha de métodos e sequência no membro; sem pilha utilizável, usa a sequência no membro e registra essa redução de capacidade. Esses fallbacks definem a chave determinística; não chamam aleatoriedade local para substituir uma decisão compartilhada ausente.

O planejamento de rotas pode seguir grafos diferentes por instância. A pilha é examinada até Sim.DoInteraction, incluindo helpers acima do componente. RoutingComponent/SimRoutingComponent e derivados/nested, Sims3.Gameplay.Routing.*, SimIFace.Route e wrappers de rota comprovados em Sim usam o RNG local.

Somente IdleManager.ChoosePostureIdle e ChooseIdleFromType foram classificados como seletores locais de apresentação. Escolhem animação/Jazz/loops/facial/thoughtballoon; leem traits/mood/buffs e escrevem campos de apresentação. Outros métodos e posturas não são excluídos genericamente.

O adaptador BeachTowel trata apenas ShouldPutUpUmbrella e ShouldTurnOnStereo de BeachTowelPosture.EnterBeachTowel, em replay manual cujo ator é o próprio dono da raiz e não é selecionável. O ramo manual/selectable da origem retorna false antes do RNG. O adaptador codifica esse mesmo false na chamada NPC da réplica com um double válido abaixo de 1 que GetFloat(0,100) arredonda para exatamente 100; RandomChance usa comparação estrita menor que. Não inventa um draw do owner. Tunings fora de [0,100] causam erro explícito. Vampiros retornam true antes dessa chamada; outros tipos, métodos, ações autônomas e participantes de raízes alheias não são adaptados. Família, seleção e tunings não são alterados.

Phone.CallChat continua aguardando o destinatário tardio e enviando uma cópia de definição com Receiver preenchido. O singleton do menu permanece intacto. O observador causal de filas permanece baseado nos callbacks e membros existentes; esta migração do RNG não muda o envio de comandos manuais.

## Eventos e diagnóstico

InteractionTrace registra IDs reais de EventTypeId e envia journal AC do owner com raiz, ator, tipo, alvo e campos escalares. Uma janela de 128 chaves compara contadores locais e recebidos após liberar o grupo. Diferenças são diagnósticas porque emissões EA podem depender de IsSelectable. O journal não chama EventTracker.SendEvent na réplica e não duplica recompensas/buffs/situações.

## Evidência e limites

- SimIFace-all.il:58209–58256: IRandom.NextDouble e RandomGen.gRandomGen.
- ScriptCore-all.il:50001–50033: provedor original e Random_NextDoubleImpl nativo.
- GameplaySystems-all.il:1737507–1739487: RandomUtil delega a RandomGen; overloads System.Random usam instâncias próprias.
- GameplaySystems-all.il:231076–231140: task do Sim corresponde a seu ObjectId.
- GameplaySystems-all.il:1134297–1134757: planejamento local CheckAndUpdateRouteForStations.
- GameplaySystems-all.il:1538337–1538395: ramos selectable/NPC de BeachTowel.
- GameplaySystems-all.il:1737691–1737717: comparação estrita dos helpers RandomChance.
- GameplaySystems-all.il:212397–212427: IsSelectable é final e depende de ActiveActor/família.
- GameplaySystems-all.il:2795345–2795560 e 2795690–2796387: seletores de idle; cópia focada em artifacts/decision-idle-evidence.il.

Os arquivos GameplaySystems/SimIFace/ScriptCore acima são os ILs extraídos em artifacts/autoload-managed. Phone está documentado em artifacts/cli-arguments/managed-Sims3GameplayObjects.il:487627–487875. A auditoria estática categorizada permanece em artifacts/interaction-branch-audit-v34.json; contagens estáticas não provam compatibilidade universal.

O modelo elimina a necessidade estrutural de yield/IO dentro do RNG. Ele não sincroniza por si só todos os estados do mundo nem corrige qualquer diferença de call graph. Para um mesmo stream, os peers precisam consumir draws na mesma ordem. Diferenças legítimas de rotas e idles foram particionadas; outros ramos IsSelectable, tarefas sem raiz, System.Random próprio e aleatoriedade nativa/Jazz continuam exigindo análise específica. Ordinais dependem da mesma ordem causal de registro. Cancelamento normal aborta sem fallback nativo nem fatal do módulo; o cleanup EA pode registrar ScriptError.

## Validação focada

\`node .\\tools\\test-interaction-decisions.js\`: **94 assertions** contra os módulos de produção. Simulator.Sleep lança NotSupportedException em toda chamada; IO é proibido durante os draws. Origem e réplica geram 2.048 valores bit-idênticos com IDs locais e provedores originais diferentes. Sessão, ator, comando, callsite e ordinal separam streams. Inclui vetor conhecido SplitMix64, normal cancel, OwnerComplete, limites, descriptor conflitante, rejeição explícita de protocolo antigo, partições de rota/idle, BeachTowel, Phone e journal.

\`node .\\tools\\check-interaction-decisions.js\`: produção completa compila contra DLLs e corlib EA. \`node .\\tools\\check-selectable-branch-ea.js\`: **7 assertions** executando RandomUtil/GetFloat reais das DLLs EA. Esses harnesses não abrem TS3W.exe; o reteste real é conduzido pelo processo principal.
`, 'utf8');
console.log('Updated current RNG model documentation; historical tape document preserved at ' + backup);
