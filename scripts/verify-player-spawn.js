const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'artifacts/player-spawn-latest-test.json'), 'utf8'));
const result = {session: manifest.session, pair: manifest.pair, verified: new Date().toISOString(), players: []};
const names = new Map();
for (const player of manifest.players) {
  const logFile = player.logFile || path.join(player.documents, 'Electronic Arts/The Sims 3/TS3MultiplayerObservation.log');
  const full = fs.readFileSync(logFile);
  const log = full.subarray(player.logStart || 0).toString('utf8');
  const slot = player.id === 'host' ? 1 : 2;
  const created = [...log.matchAll(/player created slot=(\d+) sim=(\d+) name=(.*?) household=(\d+) members=(\d+) lot=(\d+)/g)].find(m => Number(m[1]) === slot);
  assert.ok(created, `${player.id}: criacao ausente`);
  assert.equal(created[5], '1', `${player.id}: familia deve ter exatamente um membro`);
  assert.match(log, new RegExp(`player select slot=${slot} result=True selected=${created[2]} household=${created[4]} members=1`));
  assert.match(log, new RegExp(`player exported slot=${slot} .*household=${created[4]} members=1`));
  assert.match(log, new RegExp(`player arrival effect=repoTeleport sim=${created[2]}`));
  assert.doesNotMatch(log, /player bootstrap (?:error|rejected)|player arrival error/);
  names.set(slot, created[3]);
  const state = {id: player.id, slot, sim: created[2], name: created[3], household: created[4], lot: created[6], members: 1, selected: true, exported: true, arrival: true};
  const spawns = [...log.matchAll(/player instantiate slot=(\d+) sim=(\d+) result=True lot=(\d+) homeLot=(\d+) position=([^\r\n]+)/g)]
    .map(m => ({slot: Number(m[1]), sim: m[2], lot: m[3], homeLot: m[4], position: m[5]}));
  state.spawns = spawns;
  if (process.argv.includes('--require-common-lot')) {
    const ownSpawn = spawns.find(spawn => spawn.slot === slot && spawn.sim === created[2]);
    assert.ok(ownSpawn, `${player.id}: chegada no lote comum nao registrada`);
    assert.equal(ownSpawn.homeLot, created[6], `${player.id}: residencia da familia deve continuar individual`);
    state.spawnLot = ownSpawn.lot;
  }
  if (manifest.pair) {
    const otherSlot = slot === 1 ? 2 : 1;
    const imported = [...log.matchAll(/player imported slot=(\d+) sim=(\d+) name=(.*?) household=(\d+) members=(\d+) lot=(\d+) package=([^\r\n]+)/g)].find(m => Number(m[1]) === otherSlot);
    assert.ok(imported, `${player.id}: importacao do outro jogador ausente`);
    assert.equal(imported[5], '1');
    assert.notEqual(imported[4], created[4], 'jogadores nao podem compartilhar familia');
    assert.notEqual(imported[6], created[6], 'familias devem continuar com residencias individuais');
    assert.match(log, new RegExp(`player arrival effect=repoTeleport sim=${imported[2]}`));
    const peerSource = fs.readFileSync(path.join(manifest.session, `player-${otherSlot}.package`));
    const peerCopy = fs.readFileSync(path.join(player.documents, 'Electronic Arts/The Sims 3/Library', imported[7]));
    assert.deepEqual(peerCopy, peerSource, 'pacote importado deve corresponder exatamente ao exportado pelo outro jogador');
    state.peer = {slot: otherSlot, sim: imported[2], name: imported[3], household: imported[4], lot: imported[6], members: 1, packageMatchesSource: true};
    if (process.argv.includes('--require-common-lot')) {
      const peerSpawn = spawns.find(spawn => spawn.slot === otherSlot && spawn.sim === imported[2]);
      assert.ok(peerSpawn, `${player.id}: chegada do outro jogador ausente`);
      assert.equal(peerSpawn.lot, state.spawnLot, `${player.id}: jogadores devem nascer no mesmo lote`);
      assert.equal(peerSpawn.homeLot, imported[6]);
    }
  }
  result.players.push(state);
}
for (const player of result.players) if (player.peer) assert.equal(player.peer.name, names.get(player.peer.slot), 'nome do clone deve corresponder ao original');
if (process.argv.includes('--require-common-lot')) {
  assert.equal(new Set(result.players.map(player => player.spawnLot)).size, 1, 'todas as instancias devem escolher o mesmo lote de chegada');
}
for (const player of result.players) {
  const bytes = fs.readFileSync(path.join(manifest.session, `player-${player.slot}.package`));
  player.exportSha256 = crypto.createHash('sha256').update(bytes).digest('hex');
}
result.ok = true;
fs.writeFileSync(path.join(manifest.session, 'verification.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 2));
