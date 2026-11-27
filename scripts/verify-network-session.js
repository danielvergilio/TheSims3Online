const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const test = JSON.parse(fs.readFileSync(path.join(root, 'artifacts/player-spawn-latest-test.json'), 'utf8'));
const result = {session: test.session, verified: new Date().toISOString(), players: []};
for (const player of test.players) {
  const log = fs.readFileSync(player.logFile).subarray(player.logStart).toString('utf8');
  assert.ok(/wire codec selftest passed .*sharedRefs=True cycles=True eaStruct=True dynamicDefinition=True [^\r\n]*passiveClassAllocation=True/.test(log), `${player.id}: autoteste completo do codec ausente`);
  if (process.argv.includes('--require-v33')) {
    assert.match(log, /player-bootstrap=v33/, `${player.id}: pacote v33 nao confirmado`);
    assert.match(log, /wire codec selftest passed .*factoryState=True/, `${player.id}: politica de estado da factory nao confirmada no runtime`);
  }
  if (process.argv.includes('--require-world-refs'))
    assert.match(log, /wire codec selftest passed .*worldReferences=True personalPhoneReferences=True/, `${player.id}: referencias semanticas do mundo/telefone nao confirmadas no runtime`);
  if (process.argv.includes('--require-monitors')) {
    assert.match(log, /player-state monitor enabled .*owner-authoritative=True idle-only=True/);
    assert.match(log, /player-state snapshot sent sim=/);
    assert.ok((log.match(/player presentation registered sim=/g) || []).length >= 2, `${player.id}: politica visual nao registrada nos dois jogadores`);
    assert.match(log, /player presentation quiet .*balloons=blocked lookats=off unique-idles=off overlays=blocked base-pose=EA-neutral/);
  }
  assert.match(log, /session speed locked=Normal current=Normal engineLocked=True/);
  assert.match(log, /session restrictions build=False buy=False testingCheats=False/);
  assert.match(log, /session policy autonomy=OffForAllSims pets=OffForAllSims .*aging=False story=Disabled .*speed=Normal speedLocked=True/);
  const sweeps = log.split(/\r?\n/).filter(line => line.includes('dead-world sweep cycle='));
  const last = sweeps.at(-1) || '';
  assert.match(last, /simsRemaining=2 playerSims=2 nonPlayerSims=0/);
  assert.match(last, /nonPlayerHouseholds=0 validDescriptions=2 nonPlayerDescriptions=0 registeredPlayers=2 missingPlayers=0 invariant=True/);
  assert.doesNotMatch(log, /wire codec selftest failed|network pump error|player bootstrap (?:error|rejected)|MULTIPLAYER FATAL|FATAL code=/);
  const sent = [...log.matchAll(/rich command sent sim=(\d+) id=(\d+)/g)].map(m => ({sim: m[1], id: m[2]}));
  const applied = [...log.matchAll(/rich command applied sim=(\d+) id=(\d+) .*definition=([^\r\n]+)/g)].map(m => ({sim: m[1], id: m[2], definition: m[3]}));
  const rejected = log.split(/\r?\n/).filter(line => /rich (?:capture rejected|command rejected|receive error|send error)/.test(line));
  const started = [...log.matchAll(/rich interaction started sim=(\d+) id=(\d+) local=(\d+)/g)].map(m => ({sim: m[1], id: m[2], local: m[3]}));
  const lifecycle = [...log.matchAll(/rich lifecycle sent sim=(\d+) id=(\d+) status=(\d+)/g)].map(m => ({sim: m[1], id: m[2], status: Number(m[3])}));
  result.players.push({id: player.id, codec: true, speed: 'Normal/locked', autonomy: 'OffForAllSims', aging: false,
    cheats: false, buildBuy: false, deadWorld: last, sent, applied, started, lifecycle, rejected});
}
if (process.argv.includes('--require-started')) {
  for (const player of result.players) {
    assert.ok(player.applied.length > 0, `${player.id}: nenhuma acao remota aplicada`);
    for (const applied of player.applied) {
      assert.ok(player.started.some(started => started.sim === applied.sim && started.id === applied.id),
        `acao ${player.id}:${applied.id} enfileirada sem inicio de execucao confirmado`);
    }
  }
}
if (process.argv.includes('--require-actions')) {
  for (const player of result.players) {
    assert.ok(player.sent.length > 0, `${player.id}: nenhuma acao enviada`);
    assert.ok(player.applied.length > 0, `${player.id}: nenhuma acao remota aplicada`);
    assert.deepEqual(player.rejected, [], `${player.id}: interacoes recusadas`);
    for (const sent of player.sent) {
      const receiver = result.players.find(other => other.id !== player.id);
      assert.ok(receiver.applied.some(applied => applied.sim === sent.sim && applied.id === sent.id), `acao ${player.id}:${sent.id} sem aplicacao confirmada`);
    }
  }
}
result.ok = true;
fs.writeFileSync(path.join(test.session, 'network-verification.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
