const assert = require('node:assert/strict');
const net = require('node:net');
const {createRelay, PlayerSpawnAnnouncement, PlayerDisconnected, PlayerSimBase} = require('./event-relay');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function main() {
  const rejections = [];
  const relay = createRelay({port: 0, authoritativePositions: true, peerTimeoutMs: 600, onReject: diagnostic => rejections.push(diagnostic)});
  const {port} = await relay.listen();
  const peers = [];
  async function connect(slot, suffix = 1) {
    const socket = net.connect({host: '127.0.0.1', port}); socket.setEncoding('utf8');
    let buffer = ''; const waiting = [];
    socket.on('error', () => {});
    socket.on('data', chunk => {
      buffer += chunk;
      while (buffer.includes('\n')) {
        const end = buffer.indexOf('\n'), line = buffer.slice(0, end); buffer = buffer.slice(end + 1);
        assert.ok(waiting.length, 'responses are request driven'); waiting.shift()(line);
      }
    });
    await new Promise(resolve => socket.once('connect', resolve));
    const peer = {socket, slot, session: `${3000 + slot}-${suffix}`, sim: String(PlayerSimBase + BigInt(slot)), seq: 0};
    peer.request = text => new Promise(resolve => {waiting.push(resolve); socket.write(text + '\n');});
    assert.equal(await peer.request(`HELLO ${peer.session}`), 'WELCOME');
    peers.push(peer); return peer;
  }
  async function send(peer, kind, actor = 0, target = 0) {
    const sequence = peer.seq++, line = `EVENT ${peer.session} ${sequence} ${kind} ${peer.sim} ${actor} ${target}`;
    assert.equal(await peer.request(line), `ACK ${peer.session} ${sequence}`);
    return line.replace('EVENT ', 'MSG ');
  }
  async function receive(peer, expected) {
    const line = await peer.request('POLL'); if (expected) assert.equal(line, expected);
    const fields = line.split(' '); assert.equal(fields[0], 'MSG');
    assert.equal(await peer.request(`DELACK ${fields[1]} ${fields[2]}`), 'DELIVERED'); return fields;
  }
  async function register(peer) {
    const line = await send(peer, PlayerSpawnAnnouncement, peer.slot);
    for (const other of peers) if (other !== peer && !other.socket.destroyed) await receive(other, line);
  }
  async function reject(peer, line) {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Rejected control/retired slot remained connected')), 1000);
      peer.socket.once('close', () => {clearTimeout(timer); resolve();}); peer.socket.write(line + '\n');
    });
  }
  try {
    const first = await connect(1), second = await connect(2);
    await register(first); await register(second);
    assert.equal(await first.request('PING 18446744073709551615'), 'PONG 18446744073709551615');
    assert.equal(await second.request('PING 42'), 'PONG 42');
    // A Sim created in the local bootstrap is not yet registered at the relay:
    // its owner-only snapshots must wait until the D0 announcement is queued.
    const preSpawn = await connect(5);
    const prematureFunds = `EVENT ${preSpawn.session} 0 4294967218 ${preSpawn.sim} 1 20000`;
    await reject(preSpawn, prematureFunds);
    assert.equal(rejections.at(-1).reason, 'owner-sync-unregistered');
    assert.equal(rejections.at(-1).frame, prematureFunds);
    assert.equal(rejections.at(-1).lastAcceptedSequence, null);
    const funds = await send(first, 0xffffffb2, 1, 1000); await receive(second, funds);
    const relationships = await send(first, 0xffffffb3, 1, 123); await receive(second, relationships);
    const third = await connect(3);
    const replay = [];
    while (relay.peers.get(third.session).replay.length) replay.push((await receive(third)).join(' '));
    assert.ok(replay.includes(funds) && replay.includes(relationships), 'new observers receive latest funds/relationship revision');
    await register(third);
    const action = await send(first, 0xffffffb0, 77, 1);
    const offered = await second.request('POLL'); assert.equal(offered, action);
    const stale = await send(first, 0xffffffa3, 1, 999);
    first.socket.destroy(); await delay(25);
    assert.equal(relay.playerOwners.has(first.sim), false);
    // Departure must not invalidate a frame already offered before DELACK.
    const offeredFields = offered.split(' ');
    assert.equal(await second.request(`DELACK ${offeredFields[1]} ${offeredFields[2]}`), 'DELIVERED');
    for (const other of [second, third]) {
      const fields = await receive(other);
      assert.deepEqual([fields[1], fields[3], fields[4], fields[5], fields[6]], ['0-0', String(PlayerDisconnected), first.sim, '0', '0']);
      assert.equal(await other.request('POLL'), 'NONE', 'stale actor snapshots/commands are purged after departure');
    }
    assert.equal(relay.actionStates.get(`${first.sim}:77`).terminal, 3);
    const failure = `EVENT ${second.session} ${second.seq++} 4294967217 ${first.sim} 77 ${(2n << 32n) | 3n}`;
    assert.equal(await second.request(failure), `ACK ${second.session} ${second.seq - 1}`, 'late cleanup failure remains acknowledged after root owner left');
    const retry = await connect(1, 2);
    await reject(retry, `EVENT ${retry.session} 0 ${PlayerSpawnAnnouncement} ${retry.sim} 1 0`);
    assert.equal(relay.playerOwners.has(first.sim), false, 'retired slot cannot silently resurrect');
    const forged = await connect(4);
    await reject(forged, `EVENT ${forged.session} 0 ${PlayerDisconnected} ${second.sim} 0 0`);
    const heartbeat = setInterval(() => {third.request('PING 99').catch(() => {});}, 100);
    const lost = new Promise(resolve => second.socket.once('close', resolve));
    await lost; await delay(25); clearInterval(heartbeat);
    assert.equal(relay.playerOwners.has(second.sim), false, 'silent connected peer expires by deadline');
    const timeoutDeparture = await receive(third);
    assert.equal(timeoutDeparture[4], second.sim);
    assert.equal(timeoutDeparture[3], String(PlayerDisconnected));
    assert.ok(!relay.peers.get(third.session).replay.some(item => item.sim === first.sim), 'departed Sim is absent from replay cache');
    console.log('Player presence: exact heartbeat, funds/relationship replay, immediate/idle departure, in-flight ACK, stale purge, late failure, spoof rejection and no resurrection passed; no game launched.');
  } finally {
    for (const peer of peers) peer.socket.destroy();
    await new Promise(resolve => relay.server.close(resolve));
  }
}
main().catch(error => {console.error(error); process.exitCode = 1;});
