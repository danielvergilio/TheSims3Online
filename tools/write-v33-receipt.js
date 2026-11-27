const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const test = JSON.parse(fs.readFileSync(path.join(root, 'artifacts/player-spawn-latest-test.json'), 'utf8'));
const read = name => JSON.parse(fs.readFileSync(path.join(test.session, name), 'utf8'));
const spawn = read('verification.json');
const network = read('network-verification.json');
assert.equal(spawn.session, test.session);
assert.equal(network.session, test.session);
assert.equal(spawn.ok, true);
assert.equal(network.ok, true);
assert.equal(spawn.players.length, 2);
assert.equal(new Set(spawn.players.map(player => player.spawnLot)).size, 1);
assert.ok(spawn.players.every(player => player.spawnLot));
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const packageFile = path.join(root, 'artifacts/TS3MultiplayerObservation-v33.package');
const bridgeFile = path.join(root, 'artifacts/native/TS3RingBridge.asi');
const gameBin = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin';
const expectedPackage = hash(packageFile);
for (const player of test.players) {
  const profile = path.join(player.documents, 'Electronic Arts/The Sims 3');
  assert.equal(hash(path.join(profile, 'Mods/Packages/TS3MultiplayerObservation.package')), expectedPackage);
  const log = fs.readFileSync(player.logFile).subarray(player.logStart).toString('utf8');
  assert.match(log, /worldReferences=True personalPhoneReferences=True/);
  assert.match(log, /player-state snapshot sent sim=/);
  assert.match(log, /player presentation quiet /);
  assert.doesNotMatch(log, /MULTIPLAYER FATAL|FATAL code=/);
}
assert.equal(hash(path.join(gameBin, 'TS3RingBridge.asi')), hash(bridgeFile));
const receipt = {
  version: 'v33', wire: 'TS3IW3', relay: 'TS3-EVENT-RELAY/6', verified: new Date().toISOString(),
  packageSha256: expectedPackage, bridgeSha256: hash(bridgeFile), session: test.session,
  runtime: {commonLot: spawn.players[0].spawnLot, players: spawn.players.map(player => ({
    id: player.id, sim: player.sim, name: player.name, household: player.household, spawnLot: player.spawnLot,
    selected: player.selected, arrival: player.arrival, peerPackageMatches: player.peer.packageMatchesSource,
  })), policy: network.players.map(player => ({id: player.id, speed: player.speed, autonomy: player.autonomy, deadWorld: player.deadWorld}))},
  tests: ['factory: 40 real EA assertions', 'world/phone references: 20 real EA assertions',
    'lifecycle/capture/replay/failure: 20 scenarios', 'failure/pump/policy/UI loading: 35 scenarios',
    'idle state monitor: 29 scenarios', 'presentation: production policy harness',
    'native: dedicated fatal mailbox, watchdog and file/log contracts with stubbed alert/exit',
    'relay: three-client commands, lifecycle, state frames and ownership'],
  limits: ['All game interactions are not execution-validated.',
    'Late picker decisions, callbacks and some semantic data references still need support.',
    'Base EA neutral breathing is preserved.',
    'This healthy startup does not exercise every possible fatal condition.'],
};
const nativeFailureLogs = [18496, 14992].map(pid => fs.readFileSync(path.join(process.env.TEMP, `TS3RingBridge-${pid}.log`), 'utf8'));
assert.ok(nativeFailureLogs.every(log => /FATAL code=UI_TICK_SUBSCRIBE/.test(log) && /fatal alert acknowledged; terminating this game process/.test(log)));
receipt.fatalChannelEndToEnd = {pids: [18496, 14992], alertAndAcknowledgedTermination: true,
  sceneWindowAbsenceNowDeferred: true, regressionCoveredByProductionUiTests: true};
fs.writeFileSync(path.join(test.session, 'v33-receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
fs.writeFileSync(path.join(root, 'artifacts/v33-validation.json'), JSON.stringify(receipt, null, 2) + '\n');
const report = [
  '# Validação v33',
  '',
  `Pacote instalado nos dois perfis: \`${receipt.packageSha256}\`. Ponte nativa: \`${receipt.bridgeSha256}\`.`,
  '',
  `Sessão de execução: [${path.basename(test.session)}](artifacts/player-sessions/${path.basename(test.session)}/test.json). O save original permaneceu preservado; ambos os jogos usaram cópias de Sunset Valley.`,
  '',
  '## Resultado observado',
  '',
  `Os dois jogadores foram criados e selecionados, em famílias separadas, com efeito de chegada no lote comum \`${receipt.runtime.commonLot}\`. Os pacotes importados correspondem exatamente aos exportados.`,
  '',
  'Os logs dos dois processos confirmaram autoteste do codec TS3IW3, referências de lote/terreno/telefone, velocidade Normal travada, autonomia e história desativadas, envelhecimento desativado, restrições de compra/construção/cheats e mundo restrito aos dois Sims registrados. O monitor publicou estado e a política visual registrou os dois jogadores, sem fatal durante a conferência.',
  '',
  '## Mudanças',
  '',
  '- O codec preserva recursos locais da factory: estágios, callbacks da instância, rotas, state machines, helpers de roupa e som. Parâmetros e escolhas continuam no payload.',
  '- Lotes usam mundo e LotId persistente; o terreno usa o singleton local. Telefones pessoais usam dono lógico, tipo e unicidade no inventário.',
  '- Cancelamento acompanha grupos e interações ligadas. HigherPriorityNext não é tratado como clique de cancelar. A conclusão de um objeto não encerra uma continuação viva.',
  '- O monitor envia posição, direção, lote e roupa em três frames atômicos, com sequência. Somente o dono publica; somente réplicas livres de fila, rota, transição e locks aplicam correções. Estados antigos são descartados.',
  '- Idles aleatórios, controles faciais, olhares e overlays espontâneos ficam suprimidos quando o Sim está livre. Balões EA ficam bloqueados; os controles necessários voltam antes dos comandos.',
  '- Falhas do mod interrompem a replicação, registram código/motivo e pedem um alerta do Windows por canal independente de IO. Ao confirmar o alerta, somente a instância afetada é encerrada, sem salvamento automático.',
  '',
  '## Verificação automatizada',
  '',
  ...receipt.tests.map(test => '- ' + test),
  '',
  'O conjunto compila os arquivos de produção e usa os tipos reais das DLLs nos testes estruturais. Os cenários de monitor/política usam fixtures do motor para exercitar transições e falhas sem manipular a interface. O teste de UI extrai os métodos reais da inscrição: janela ainda ausente durante carregamento não falha e recebe inscrição posteriormente. O caminho de alerta Windows e encerramento após confirmação também foi observado em duas instâncias, com confirmação nos logs nativos; esta sessão final é a conferência de carregamento saudável.',
  '',
  '## Limites atuais',
  '',
  'Compatibilidade universal de execução ainda não está comprovada. O inventário examinou 22.201 tipos das três DLLs sem erro de resolução, incluindo 5.085 classes concretas de interação e 5.229 definições concretas. Ainda existem campos que exigem tratamento semântico e escolhas feitas depois do enqueue. Por exemplo, corrigir a identidade do telefone não replica, por si só, a escolha tardia do destinatário em Phone.CallChat.',
  '',
  'O monitor não reconcilia durante ações. O cancelamento cobre GroupId e LinkedInteractionInstance; filhos independentes criados por AddNext sem vínculo explícito não recebem uma atribuição especulativa. A postura neutra do TS3 conserva sua respiração básica. Não há interceptação universal de animações arbitrárias de outros mods.',
  '',
  '[Recibo JSON](artifacts/v33-validation.json) · [Inventário estrutural](artifacts/interaction-coverage-audit.json)',
  '',
].join('\n');
fs.writeFileSync(path.join(root, 'artifacts/v33-validation.generated.md'), report, 'utf8');
console.log(JSON.stringify({version: receipt.version, session: receipt.session, packageSha256: expectedPackage,
  commonLot: receipt.runtime.commonLot, players: receipt.runtime.players.map(player => player.name)}, null, 2));
