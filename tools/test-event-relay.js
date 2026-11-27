const assert = require('node:assert/strict');
const net = require('node:net');
const { createRelay, PlayerSpawnAnnouncement, PlayerDisconnected, PositionSnapshot, PlayerSimBase } = require('./event-relay');

async function client(port, session) {
  const socket = net.createConnection({host: '127.0.0.1', port});
  socket.setEncoding('utf8');
  let buffer = '', pending = [];
  socket.on('data', chunk => {
    buffer += chunk;
    while (buffer.includes('\n')) { const i = buffer.indexOf('\n'); const line = buffer.slice(0, i); buffer = buffer.slice(i + 1); const waiter = pending.shift(); if (!waiter) throw Error('Linha inesperada'); waiter(line); }
  });
  await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('error', reject); });
  const request = line => new Promise(resolve => { pending.push(resolve); socket.write(line + '\n'); });
  assert.equal(await request(`HELLO ${session}`), 'WELCOME');
  return { socket, request };
}

async function playerOwnershipTests() {
  const delivered = [];
  const relay = createRelay({port: 0, queueLimit: 1, authoritativePositions: true, onEvent: event => delivered.push(event)});
  const address = await relay.listen();
  const sockets = [];
  const connect = async session => { const peer = await client(address.port, session); sockets.push(peer.socket); return peer; };
  const hostSim = String(PlayerSimBase + 1n), guestSim = String(PlayerSimBase + 2n);
  const announcement = (session, sequence, sim, slot, target = 0) => `EVENT ${session} ${sequence} ${PlayerSpawnAnnouncement} ${sim} ${slot} ${target}`;
  const position = (session, sequence, sim, x = 123) => `EVENT ${session} ${sequence} ${PositionSnapshot} ${sim} ${x} 456`;
  const receive = async (peer, expected) => {
    assert.equal(await peer.request('POLL'), expected.replace(/^EVENT /, 'MSG '));
    const fields = expected.split(' ');
    assert.equal(await peer.request(`DELACK ${fields[1]} ${fields[2]}`), 'DELIVERED');
  };
  const rejected = async (peer, event) => {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('Evento invalido nao desconectou o cliente')), 2000);
      peer.socket.once('close', () => { clearTimeout(timeout); resolve(); });
      peer.socket.write(event + '\n');
    });
  };
  try {
    const host = await connect('100-1'), guest = await connect('200-1');
    const hostSpawn = announcement('100-1', 0, hostSim, 1);
    const guestSpawn = announcement('200-1', 0, guestSim, 2);
    assert.equal(await host.request(hostSpawn), 'ACK 100-1 0');
    await receive(guest, hostSpawn);
    assert.equal(await guest.request(guestSpawn), 'ACK 200-1 0');
    await receive(host, guestSpawn);
    assert.equal(await host.request('POLL'), 'NONE');
    assert.equal(await guest.request('POLL'), 'NONE');

    const hostPosition = position('100-1', 1, hostSim);
    const guestPosition = position('200-1', 1, guestSim);
    assert.equal(await host.request(hostPosition), 'ACK 100-1 1');
    await receive(guest, hostPosition);
    assert.equal(await guest.request(guestPosition), 'ACK 200-1 1');
    await receive(host, guestPosition);
    // The old host authority must not move the guest's registered Sim, or vice versa.
    assert.equal(await host.request(position('100-1', 2, guestSim, 999)), 'ACK 100-1 2');
    assert.equal(await guest.request('POLL'), 'NONE');
    assert.equal(await guest.request(position('200-1', 2, hostSim, 999)), 'ACK 200-1 2');
    assert.equal(await host.request('POLL'), 'NONE');

    const observedBeforeReplay = delivered.length;
    const late = await connect('300-1');
    assert.equal(delivered.length, observedBeforeReplay);
    assert.equal(relay.peers.get('300-1').queue.length, 0);
    assert.equal(relay.peers.get('300-1').replay.length, 4);
    const newerGuestPosition = position('200-1', 3, guestSim, 789);
    assert.equal(await guest.request(newerGuestPosition), 'ACK 200-1 3');
    assert.equal(await host.request(position('100-1', 3, hostSim)), 'BUSY');
    await receive(late, hostSpawn);
    await receive(late, hostPosition);
    await receive(late, guestSpawn);
    await receive(late, guestPosition);
    await receive(late, newerGuestPosition);
    await receive(host, newerGuestPosition);
    assert.equal(await late.request('POLL'), 'NONE');

    guest.socket.destroy();
    await new Promise(resolve => setTimeout(resolve, 20));
    for (const recipient of [host, late]) {
      const departure = (await recipient.request('POLL')).split(' ');
      assert.deepEqual([departure[0], departure[1], departure[3], departure[4]], ['MSG', '0-0', String(PlayerDisconnected), guestSim]);
      assert.equal(await recipient.request(`DELACK ${departure[1]} ${departure[2]}`), 'DELIVERED');
    }
    assert.equal(relay.playerOwners.has(guestSim), false);
    const guestAgain = await connect('200-1');
    // Connecting again cannot resurrect a removed Sim or regain its authority.
    assert.equal(relay.playerOwners.has(guestSim), false);
    const reconnectedPosition = position('200-1', 4, guestSim, 888);
    assert.equal(await guestAgain.request(reconnectedPosition), 'ACK 200-1 4');
    assert.equal(await host.request('POLL'), 'NONE');
    assert.equal(await late.request('POLL'), 'NONE');
    // Reclaiming a departed slot requires restarting the shared world session.
    const replacement = await connect('200-2');
    const replacementSpawn = announcement('200-2', 0, guestSim, 2);
    await rejected(replacement, replacementSpawn);
    const newPid = await connect('600-1');
    const newSpawn = announcement('600-1', 0, guestSim, 2);
    await rejected(newPid, newSpawn);
    assert.equal(relay.playerOwners.has(guestSim), false);
    await rejected(await connect('400-1'), announcement('400-1', 0, guestSim, 2));
    assert.equal(relay.playerOwners.has(guestSim), false);
    for (const [index, sim, slot, target] of [[0, hostSim, 0, 0], [1, hostSim, 9, 0], [2, hostSim, 2, 0], [3, hostSim, 1, 1], [4, '123', 1, 0]]) {
      const session = `${500 + index}-1`;
      await rejected(await connect(session), announcement(session, 0, sim, slot, target));
    }
    assert.equal(relay.playerOwners.size, 1);
    assert.ok([...relay.peers.values()].every(peer => peer.queue.length <= 1 && peer.replay.length <= 16));
  } finally {
    for (const socket of sockets) socket.destroy();
    await new Promise(resolve => relay.server.close(resolve));
  }
}

async function interactionFanoutTests() {
  const delivered = [];
  const relay = createRelay({port: 0, queueLimit: 8, authoritativePositions: true,
    onEvent: (event, targets) => delivered.push({event, targets})});
  const address = await relay.listen();
  const players = [];
  const receive = async (peer, expected) => {
    assert.equal(await peer.request('POLL'), expected.replace(/^EVENT /, 'MSG '));
    const fields = expected.split(' ');
    assert.equal(await peer.request(`DELACK ${fields[1]} ${fields[2]}`), 'DELIVERED');
  };
  try {
    // Connect the host first, then two guests. All players register their own
    // Sim before issuing commands, including the legacy position-authority host.
    for (let index = 0; index < 3; index++) {
      const session = `${700 + index}-1`;
      const peer = await client(address.port, session);
      players.push({...peer, session, slot: index + 1, sim: String(PlayerSimBase + BigInt(index + 1))});
    }
    for (const player of players) {
      const announcement = `EVENT ${player.session} 0 ${PlayerSpawnAnnouncement} ${player.sim} ${player.slot} 0`;
      assert.equal(await player.request(announcement), `ACK ${player.session} 0`);
      for (const other of players) if (other !== player) await receive(other, announcement);
      assert.equal(await player.request('POLL'), 'NONE', 'spawn announcement must not echo to its sender');
    }
    assert.equal(relay.playerOwners.size, 3);
    delivered.length = 0;

    for (const player of players) {
      const command = `EVENT ${player.session} 1 4294967216 ${player.sim} 987 18446744073709551615`;
      assert.equal(await player.request(command), `ACK ${player.session} 1`);
      for (const other of players) if (other !== player) await receive(other, command);
      assert.equal(await player.request('POLL'), 'NONE');
    }
    delivered.length = 0;

    for (const [index, player] of players.entries()) {
      const target = players[(index + 1) % players.length];
      // Reuse interaction ID 77 across processes: routing must preserve each
      // Sim's sequence independently, without host re-originating guest actions.
      const frames = [
        `4294967285 ${player.sim} ${target.sim} 18446744073709551615`, // definition header
        `4294967286 ${player.sim} 4756577763504089884 1147240142`, // destination
        `4294967287 ${player.sim} 12884901888 42`, // parameter: int, index 0
        `4294967284 ${player.sim} 77 0`, // command
        `4294967283 ${player.sim} 77 0`, // cancellation
      ].map((frame, frameIndex) => `EVENT ${player.session} ${frameIndex + 2} ${frame}`);
      const before = delivered.length;
      for (const [frameIndex, frame] of frames.entries()) {
        assert.equal(await player.request(frame), `ACK ${player.session} ${frameIndex + 2}`);
      }
      assert.equal(await player.request('POLL'), 'NONE', 'interaction batch must not echo to its sender');
      for (const other of players) {
        if (other === player) continue;
        for (const frame of frames) await receive(other, frame);
        assert.equal(await other.request('POLL'), 'NONE', 'each recipient must receive the batch exactly once');
      }
      const routed = delivered.slice(before);
      assert.equal(routed.length, frames.length);
      assert.ok(routed.every(({event, targets}) => event.source === player.session && event.sim === player.sim && targets === 2),
        'the central relay must fan out the original sender directly to both other players');
      assert.deepEqual(routed.map(({event}) => event.eventType), [0xfffffff5, 0xfffffff6, 0xfffffff7, 0xfffffff4, 0xfffffff3]);
    }
    assert.equal(delivered.length, 15);
    // Idle reconciliation carries position, facing, lot and outfit as one
    // sequence. Preserve all 64-bit fields for every registered owner.
    for (const player of players) {
      const sequence = 42n;
      const metadata = (sequence << 32n) | (19n << 16n) | 3n;
      const stateFrames = [
        `4294967200 ${player.sim} 4756577763504089884 ${sequence << 32n | 1147240142n}`,
        `4294967201 ${player.sim} 4575657221408423936 ${sequence << 32n}`,
        `4294967202 ${player.sim} 650770286308919392 ${metadata}`,
      ].map((frame, index) => `EVENT ${player.session} ${index + 7} ${frame}`);
      for (const [index, frame] of stateFrames.entries())
        assert.equal(await player.request(frame), `ACK ${player.session} ${index + 7}`);
      for (const other of players) if (other !== player)
        for (const frame of stateFrames) await receive(other, frame);
      assert.equal(await player.request('POLL'), 'NONE');
    }
    // A registered player still cannot impersonate another Sim's idle state.
    const [first, second] = players;
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(Error('Idle state ownership was not enforced')), 2000);
      first.socket.once('close', () => { clearTimeout(timeout); resolve(); });
      first.socket.write(`EVENT ${first.session} 10 4294967200 ${second.sim} 1 2\n`);
    });
    const departure = (await second.request('POLL')).split(' ');
    assert.deepEqual([departure[0], departure[1], departure[3], departure[4]], ['MSG', '0-0', String(PlayerDisconnected), first.sim]);
    assert.equal(await second.request(`DELACK ${departure[1]} ${departure[2]}`), 'DELIVERED');
    assert.equal(await second.request('POLL'), 'NONE');
  } finally {
    for (const player of players) player.socket.destroy();
    await new Promise(resolve => relay.server.close(resolve));
  }
}

async function run() {
  const delivered = [];
  let onGuestDisconnected;
  const relay = createRelay({port: 0, queueLimit: 1, onEvent: event => delivered.push(event), onConnection: (session, connected) => {
    if (session === '2-1' && !connected && onGuestDisconnected) onGuestDisconnected();
  }});
  const address = await relay.listen();
  const a = await client(address.port, '1-1');
  const b = await client(address.port, '2-1');
  const e0 = 'EVENT 1-1 0 370 18446744073709551615 5 6';
  assert.equal(await a.request(e0), 'ACK 1-1 0');
  assert.equal(await a.request(e0), 'ACK 1-1 0');
  assert.equal(delivered.length, 1);
  assert.equal(await a.request('EVENT 1-1 1 2 4 5 6'), 'BUSY');
  assert.equal(await b.request('POLL'), 'MSG 1-1 0 370 18446744073709551615 5 6');
  const guestDisconnected = new Promise(resolve => { onGuestDisconnected = resolve; });
  b.socket.destroy();
  await guestDisconnected;
  assert.equal(await a.request('EVENT 1-1 1 2 4 5 6'), 'ACK 1-1 1');
  assert.equal(relay.peers.get('2-1').queue.length, 1);
  const b2 = await client(address.port, '2-1');
  assert.equal(await b2.request('POLL'), 'MSG 1-1 0 370 18446744073709551615 5 6');
  assert.equal(await b2.request('DELACK 1-1 0'), 'DELIVERED');
  assert.equal(await b2.request('POLL'), 'NONE');
  assert.equal(await a.request('EVENT 1-1 2 2 4 5 6'), 'ACK 1-1 2');
  assert.equal(await b2.request('POLL'), 'MSG 1-1 2 2 4 5 6');
  assert.equal(await b2.request('DELACK 1-1 2'), 'DELIVERED');
  assert.equal(await b2.request('POLL'), 'NONE');
  a.socket.destroy(); b2.socket.destroy();
  await new Promise(resolve => relay.server.close(resolve));
  const authorityRelay = createRelay({port: 0, authoritativePositions: true});
  const authorityAddress = await authorityRelay.listen();
  const probe = net.createConnection({host:'127.0.0.1', port:authorityAddress.port});
  const probeResult = new Promise(resolve => { let data = ''; probe.setEncoding('utf8'); probe.on('data', chunk => data += chunk); probe.on('end', () => resolve(data)); });
  await new Promise(resolve => probe.once('connect', resolve));
  probe.write('PING\n');
  assert.equal(await probeResult, 'TS3-EVENT-RELAY/8\n');
  const host = await client(authorityAddress.port, '10-1');
  const guest = await client(authorityAddress.port, '20-1');
  assert.equal(await guest.request('EVENT 20-1 0 4294967280 154 123 456'), 'ACK 20-1 0');
  assert.equal(await host.request('POLL'), 'NONE');
  assert.equal(await host.request('EVENT 10-1 0 4294967280 154 123 456'), 'ACK 10-1 0');
  assert.equal(await guest.request('POLL'), 'MSG 10-1 0 4294967280 154 123 456');
  assert.equal(await guest.request('DELACK 10-1 0'), 'DELIVERED');
  assert.equal(await host.request('EVENT 10-1 1 4294967281 152 154 987'), 'ACK 10-1 1');
  assert.equal(await host.request('EVENT 10-1 2 4294967283 152 987 0'), 'ACK 10-1 2');
  assert.equal(await guest.request('POLL'), 'MSG 10-1 1 4294967281 152 154 987');
  assert.equal(await guest.request('DELACK 10-1 1'), 'DELIVERED');
  assert.equal(await guest.request('POLL'), 'MSG 10-1 2 4294967283 152 987 0');
  assert.equal(await guest.request('DELACK 10-1 2'), 'DELIVERED');
  assert.equal(await host.request('EVENT 10-1 3 4294967285 152 400 555'), 'ACK 10-1 3');
  assert.equal(await host.request('EVENT 10-1 4 4294967284 152 988 0'), 'ACK 10-1 4');
  assert.equal(await guest.request('POLL'), 'MSG 10-1 3 4294967285 152 400 555');
  assert.equal(await guest.request('DELACK 10-1 3'), 'DELIVERED');
  assert.equal(await guest.request('POLL'), 'MSG 10-1 4 4294967284 152 988 0');
  assert.equal(await guest.request('DELACK 10-1 4'), 'DELIVERED');
  assert.equal(await guest.request('EVENT 20-1 1 4294967285 154 401 777'), 'ACK 20-1 1');
  assert.equal(await guest.request('EVENT 20-1 2 4294967284 154 1234 0'), 'ACK 20-1 2');
  assert.equal(await host.request('POLL'), 'MSG 20-1 1 4294967285 154 401 777');
  assert.equal(await host.request('DELACK 20-1 1'), 'DELIVERED');
  assert.equal(await host.request('POLL'), 'MSG 20-1 2 4294967284 154 1234 0');
  assert.equal(await host.request('DELACK 20-1 2'), 'DELIVERED');
  assert.equal(await host.request('EVENT 10-1 5 4294967285 152 4294967297 123'), 'ACK 10-1 5');
  assert.equal(await host.request('EVENT 10-1 6 4294967286 152 456 789'), 'ACK 10-1 6');
  assert.equal(await host.request('EVENT 10-1 7 4294967284 152 1001 0'), 'ACK 10-1 7');
  assert.equal(await guest.request('POLL'), 'MSG 10-1 5 4294967285 152 4294967297 123');
  assert.equal(await guest.request('DELACK 10-1 5'), 'DELIVERED');
  assert.equal(await guest.request('POLL'), 'MSG 10-1 6 4294967286 152 456 789');
  assert.equal(await guest.request('DELACK 10-1 6'), 'DELIVERED');
  assert.equal(await guest.request('POLL'), 'MSG 10-1 7 4294967284 152 1001 0');
  assert.equal(await guest.request('DELACK 10-1 7'), 'DELIVERED');
  assert.equal(await host.request('EVENT 10-1 8 4294967285 152 400 555'), 'ACK 10-1 8');
  assert.equal(await host.request('EVENT 10-1 9 4294967287 152 12884901888 42'), 'ACK 10-1 9');
  assert.equal(await host.request('EVENT 10-1 10 4294967284 152 1002 0'), 'ACK 10-1 10');
  assert.equal(await guest.request('POLL'), 'MSG 10-1 8 4294967285 152 400 555');
  assert.equal(await guest.request('DELACK 10-1 8'), 'DELIVERED');
  assert.equal(await guest.request('POLL'), 'MSG 10-1 9 4294967287 152 12884901888 42');
  assert.equal(await guest.request('DELACK 10-1 9'), 'DELIVERED');
  assert.equal(await guest.request('POLL'), 'MSG 10-1 10 4294967284 152 1002 0');
  assert.equal(await guest.request('DELACK 10-1 10'), 'DELIVERED');
  const buildFrames = [
    '4294967264 152 600 17179869189',
    '4294967265 152 123456789 987654321',
    '4294967266 152 42 123',
    '4294967267 152 456 0',
    '4294967269 152 0 0',
  ];
  for (let i = 0; i < buildFrames.length; i++) {
    const sequence = 11 + i;
    assert.equal(await host.request(`EVENT 10-1 ${sequence} ${buildFrames[i]}`), `ACK 10-1 ${sequence}`);
    assert.equal(await guest.request('POLL'), `MSG 10-1 ${sequence} ${buildFrames[i]}`);
    assert.equal(await guest.request(`DELACK 10-1 ${sequence}`), 'DELIVERED');
  }
  assert.equal(await guest.request('EVENT 20-1 3 4294967271 152 600 800'), 'ACK 20-1 3');
  assert.equal(await host.request('POLL'), 'MSG 20-1 3 4294967271 152 600 800');
  assert.equal(await host.request('DELACK 20-1 3'), 'DELIVERED');
  host.socket.destroy(); guest.socket.destroy();
  await new Promise(resolve => authorityRelay.server.close(resolve));
  await playerOwnershipTests();
  await interactionFanoutTests();
  console.log('Relay: ordem, deduplicacao, reconexao, fila cheia, IDs de 64 bits, posse por jogador, replay, comandos e snapshots de estado dos tres jogadores validados');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
