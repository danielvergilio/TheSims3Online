const assert = require('node:assert/strict');
const {recoveryBootstrap} = require('./network-recovery-client');
const {wireTokens} = require('./network-artifact-store');
const {prepareNetworkClient} = require('./network-client');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const crypto = require('node:crypto');
const sim = '6076256740943331329';
const identity = {sessionId: 'test-room', slot: 1, incarnation: 1, restoring: false};
const recovery = {sessionId: identity.sessionId, incarnation: 1, restoring: false, checkpoint: null,
  players: [{slot: 1, incarnation: 1, connected: true, checkpoint: null}]};
let checks = 0;
const check = (value, message) => {assert.ok(value, message); ++checks;};
const first = wireTokens(recoveryBootstrap(identity, recovery));
check(first.length === 21 && first[17] === '0' && first[18] === '0', 'a not-yet-assigned peer remains incarnation zero until its first C3');
check(first[15] === '1' && first[16] === '1', 'own identity is present and active');
const offline = structuredClone(recovery); offline.players.push({slot: 2, incarnation: 7, connected: false});
const known = wireTokens(recoveryBootstrap(identity, offline));
check(known[17] === '7' && known[18] === '0', 'a known offline player retains its generation and cannot be resurrected by old C3');
for (const mutate of [
  value => {value.sessionId = 'old-room';}, value => {value.incarnation = 2;},
  value => {value.restoring = 'false';}, value => {value.players = [];},
  value => {value.players.push({...value.players[0]});}, value => {value.players[0].incarnation = 0;},
  value => {value.players[0].connected = false;}, value => {value.players[0].slot = 3;},
  value => {value.players[0].checkpoint = {revision: '1', familyKey: 'checkpoints/other-player-1.package'};},
]) {
  const invalid = structuredClone(recovery); mutate(invalid);
  assert.throws(() => recoveryBootstrap(identity, invalid), /recuperacao|Familia/); ++checks;
}
const returning = {...identity, incarnation: 2, restoring: true};
const checkpoint = {revision: '4294967301', familyKey: `checkpoints/${sim}-4294967301.package`, funds: 12345,
  inventory: {generation: '4294967299', manifestKey: `inventory/${sim}-4294967299.wire`, packageKey: `inventory/${sim}-4294967299.package`},
  positionPacket: {actor: '1', target: '2'}, forwardPacket: {actor: '3', target: '4'}, outfitPacket: {actor: '5', target: '6'}};
const resumed = {...recovery, incarnation: 2, restoring: true, checkpoint,
  players: [{slot: 1, incarnation: 2, connected: true, checkpoint}]};
const restored = wireTokens(recoveryBootstrap(returning, resumed));
check(restored[1] === '2' && restored[3] === checkpoint.revision && restored[7] === '4294967299', 'new connection recovers the old confirmed checkpoint without changing its inventory generation');
for (const mutate of [
  value => {value.checkpoint = null;}, value => {value.checkpoint.inventory.manifestKey = '../other.wire';},
  value => {value.checkpoint.familyKey = 'checkpoints/other-player-4294967301.package';},
  value => {value.checkpoint.positionPacket.actor = '18446744073709551616';},
  value => {value.checkpoint.positionPacket.actor = 1000000000000000000;},
  value => {value.checkpoint.outfitPacket.target = undefined;}, value => {value.checkpoint.funds = -1;},
]) {
  const invalid = structuredClone(resumed); mutate(invalid);
  assert.throws(() => recoveryBootstrap({...returning, checkpoint}, invalid), /recuperacao|Familia/); ++checks;
}
async function earlyValidation() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ts3-recovery-response-'));
  const documents = path.join(directory, 'Documents'), saveName = 'TS3MP-test-room.sims3';
  const existing = path.join(documents, 'Electronic Arts/The Sims 3/Saves', saveName);
  fs.mkdirSync(existing, {recursive: true}); fs.writeFileSync(path.join(existing, 'untouched'), 'previous disposable save');
  const bytes = Buffer.from('test baseline');
  const hash = value => crypto.createHash('sha256').update(value).digest('hex');
  const files = [{path: 'Meta.data', size: bytes.length, sha256: hash(bytes)}];
  let downloads = 0, leaves = 0;
  const server = http.createServer((req, res) => {
    let value;
    if (req.url === '/status') value = {protocol: 'TS3-MULTIPLAYER/2'};
    else if (req.url.endsWith('/join')) value = {...identity, playerId: '12345', roomId: 'test', token: 'a'.repeat(64), resumeKey: 'b'.repeat(64), connectionNonce: '12', eventPort: 123, chatPort: 124, saveName, worldManifestHash: hash(JSON.stringify(files))};
    else if (req.url.endsWith('/world/manifest')) value = {sessionId: identity.sessionId, saveName, sha256: hash(JSON.stringify(files)), files};
    else if (req.url.endsWith('/recovery')) value = {...recovery, sessionId: 'stale-session'};
    else if (req.url.endsWith('/leave')) {++leaves; value = {left: true};}
    else {++downloads; res.writeHead(500).end(); return;}
    res.writeHead(200, {'Content-Type': 'application/json'}).end(JSON.stringify(value));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const config = {documents, identityDirectory: path.join(directory, 'identities'), serverUrl: `http://127.0.0.1:${server.address().port}`, room: 'test', playerName: 'Test'};
    await assert.rejects(prepareNetworkClient(config, {cacheRoot: path.join(directory, 'cache'), compatibility: {test: 'fixture'}}), /conexao confirmada/); ++checks;
    check(downloads === 0 && leaves === 1, 'stale recovery is rejected and connection released before downloading the world');
    check(fs.readFileSync(path.join(existing, 'untouched'), 'utf8') === 'previous disposable save' && fs.readdirSync(path.dirname(existing)).length === 1,
      'invalid recovery never renames or replaces the previous save');
  } finally {
    await new Promise(resolve => server.close(resolve));
    const resolved = path.resolve(directory);
    if (path.dirname(resolved) !== path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith('ts3-recovery-response-')) throw Error('Unsafe fixture cleanup.');
    fs.rmSync(resolved, {recursive: true, force: true});
  }
  console.log(`Recovery bootstrap: ${checks} checks passed; first-join generation, roster identity and rejection before save/download changes.`);
}
earlyValidation().catch(error => {console.error(error.stack); process.exitCode = 1;});
