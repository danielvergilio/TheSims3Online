const net = require('node:net');
const assert = require('node:assert/strict');
const {createRelay, PlayerSimBase, PlayerSpawnAnnouncement} = require('./event-relay');
async function connect(port, slot) {
  const session = `${900 + slot}-1`;
  const socket = net.connect({host: '127.0.0.1', port}); socket.setEncoding('utf8');
  let buffer = ''; const waiting = [];
  socket.on('data', data => {
    buffer += data;
    while (buffer.includes('\n')) { const i = buffer.indexOf('\n'); const line = buffer.slice(0, i); buffer = buffer.slice(i + 1); waiting.shift()(line); }
  });
  await new Promise((resolve, reject) => {socket.once('connect', resolve); socket.once('error', reject);});
  const request = text => new Promise(resolve => {waiting.push(resolve); socket.write(text + '\n');});
  assert.equal(await request(`HELLO ${session}`), 'WELCOME');
  return {socket, session, slot, sim: String(PlayerSimBase + BigInt(slot)), sequence: 0, request};
}
async function run() {
  const relay = createRelay({port: 0, authoritativePositions: true});
  const address = await relay.listen(); const peers = [];
  const receive = async (peer, event) => {
    assert.equal(await peer.request('POLL'), event.replace('EVENT ', 'MSG '));
    const fields = event.split(' '); assert.equal(await peer.request(`DELACK ${fields[1]} ${fields[2]}`), 'DELIVERED');
  };
  const send = async (peer, type, sim, actor, target) => {
    const sequence = peer.sequence++; const event = `EVENT ${peer.session} ${sequence} ${type} ${sim} ${actor} ${target}`;
    assert.equal(await peer.request(event), `ACK ${peer.session} ${sequence}`); return event;
  };
  const packed = (slot, status) => (BigInt(slot) << 32n) | BigInt(status);
  try {
    for (let slot = 1; slot <= 3; slot++) peers.push(await connect(address.port, slot));
    for (const peer of peers) {
      const event = await send(peer, PlayerSpawnAnnouncement, peer.sim, peer.slot, 0);
      for (const other of peers) if (other !== peer) await receive(other, event);
    }
    const [host, guest, observer] = peers;
    const command = await send(guest, 0xffffffb0, guest.sim, 77, 123);
    await receive(host, command); await receive(observer, command);
    // A replica completing early cannot finish the owner's action.
    await send(observer, 0xffffffb1, guest.sim, 77, packed(3, 2));
    assert.equal(await host.request('POLL'), 'NONE'); assert.equal(await guest.request('POLL'), 'NONE');
    assert.equal(relay.actionStates.get(`${guest.sim}:77`).terminal, 0);
    // Any replica's real failure stops the original and the other replicas.
    const failure = await send(host, 0xffffffb1, guest.sim, 77, packed(1, 3));
    await receive(guest, failure); await receive(observer, failure);
    assert.equal(relay.actionStates.get(`${guest.sim}:77`).terminal, 3);
    await send(guest, 0xffffffb1, guest.sim, 77, packed(2, 4));
    assert.equal(await host.request('POLL'), 'NONE'); assert.equal(await observer.request('POLL'), 'NONE');
    const next = await send(host, 0xffffffb0, host.sim, 78, 123);
    await receive(guest, next); await receive(observer, next);
    const completed = await send(host, 0xffffffb1, host.sim, 78, packed(1, 2));
    await receive(guest, completed); await receive(observer, completed);
    assert.equal(relay.actionStates.get(`${host.sim}:78`).terminal, 2);
    // Root completion can precede a continuation's cancellation. A click on
    // the other participant must still reach the owner and every other copy.
    const lateCancel = await send(guest, 0xffffffb1, host.sim, 78, packed(2, 4));
    await receive(host, lateCancel); await receive(observer, lateCancel);
    assert.equal(relay.actionStates.get(`${host.sim}:78`).terminal, 4);
    await send(observer, 0xffffffb1, host.sim, 78, packed(3, 4));
    await send(host, 0xffffffb1, host.sim, 78, packed(1, 2));
    assert.equal(await host.request('POLL'), 'NONE');
    assert.equal(await guest.request('POLL'), 'NONE');
    assert.equal(await observer.request('POLL'), 'NONE');
    // A replica which failed even after the owner completed must stop the
    // shared action everywhere, so success cannot conceal divergence.
    const third = await send(host, 0xffffffb0, host.sim, 79, 321);
    await receive(guest, third); await receive(observer, third);
    const done = await send(host, 0xffffffb1, host.sim, 79, packed(1, 2));
    await receive(guest, done); await receive(observer, done);
    const lateFailure = await send(guest, 0xffffffb1, host.sim, 79, packed(2, 3));
    await receive(host, lateFailure); await receive(observer, lateFailure);
    assert.equal(relay.actionStates.get(`${host.sim}:79`).terminal, 3);
    // Identical process-local IDs belong to independent logical Sims.
    const separate = await send(guest, 0xffffffb0, guest.sim, 79, 456);
    await receive(host, separate); await receive(observer, separate);
    const separateCancel = await send(guest, 0xffffffb1, guest.sim, 79, packed(2, 4));
    await receive(host, separateCancel); await receive(observer, separateCancel);
    assert.equal(relay.actionStates.get(`${guest.sim}:79`).terminal, 4);
    assert.equal(relay.actionStates.get(`${host.sim}:79`).terminal, 3);
    console.log('Lifecycle: tres jogadores, falha global, dono da conclusao, cancelamento de continuacao apos conclusao, deduplicacao e IDs independentes validados');
  } finally { for (const peer of peers) peer.socket.destroy(); await new Promise(resolve => relay.server.close(resolve)); }
}
run().catch(error => {console.error(error); process.exitCode = 1;});
