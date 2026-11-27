const assert = require('node:assert/strict');
const net = require('node:net');
const { createChatRelay } = require('./chat-relay');
async function connect(port, session) {
  const socket = net.createConnection({host:'127.0.0.1', port});
  socket.setEncoding('utf8');
  const lines = [], waiting = [], players = []; let buffer = '';
  socket.on('data', chunk => { buffer += chunk; while (buffer.includes('\n')) { const n = buffer.indexOf('\n'); const line = buffer.slice(0,n); buffer = buffer.slice(n+1); if (line.startsWith('PLAYER ') || line.startsWith('REMOVE ')) {players.push(line); continue;} const next = waiting.shift(); if (next) next(line); else lines.push(line); } });
  await new Promise((resolve, reject) => { socket.once('connect', resolve); socket.once('error', reject); });
  socket.write(`HELLO ${session}\n`);
  return {socket, players, next: () => new Promise(resolve => lines.length ? resolve(lines.shift()) : waiting.push(resolve))};
}
const decode = line => { assert.ok(line.startsWith('LINE ')); return Buffer.from(line.slice(5), 'base64').toString('utf8'); };
async function run() {
  const relay = createChatRelay({port:0}); const address = await relay.listen();
  const a = await connect(address.port, '11-111');
  const nameA = (await a.next()).replace('WELCOME ', '');
  assert.match(nameA, /^Player-\d{6}$/); assert.match(decode(await a.next()), /loading/);
  const b = await connect(address.port, '22-222');
  assert.match(decode(await b.next()), /loading/);
  const nameB = (await b.next()).replace('WELCOME ', ''); assert.notEqual(nameA, nameB);
  assert.match(decode(await a.next()), /loading/); assert.match(decode(await b.next()), /loading/);
  relay.observeEvent({source:'11-999',eventType:0xfffffff2});
  assert.match(decode(await a.next()), /ready/); assert.match(decode(await b.next()), /ready/);
  relay.observeConnection('11-999', true);
  assert.match(decode(await a.next()), /game bridge/); assert.match(decode(await b.next()), /game bridge/);
  relay.observeEvent({source:'11-999',eventType:0xffffffde,sim:'152'});
  a.socket.write(`SAY ${Buffer.from('Hello, 🌍!','utf8').toString('base64')}\n`);
  assert.equal(decode(await a.next()), `${nameA}: Hello, 🌍!`);
  assert.equal(await a.next(), `BUBBLE 152 ${Buffer.from('Hello, 🌍!','utf8').toString('base64')}`);
  assert.equal(decode(await b.next()), `${nameA}: Hello, 🌍!`);
  assert.equal(await b.next(), `BUBBLE 152 ${Buffer.from('Hello, 🌍!','utf8').toString('base64')}`);
  relay.observeEvent({source:'22-888',eventType:0xfffffff4});
  assert.match(decode(await a.next()), /queued an interaction/); assert.match(decode(await b.next()), /queued an interaction/);
  b.socket.write(`SAY ${Buffer.from('no Sim', 'utf8').toString('base64')}\n`);
  assert.equal(decode(await a.next()), `${nameB}: no Sim`);
  assert.equal(decode(await b.next()), `${nameB}: no Sim`);
  assert.match(decode(await b.next()), /select a Sim/);
  const logicalSim = String(0x5453335000000000n + 2n);
  const spawn = {source:'22-888', eventType:0xffffffd0, sim:logicalSim, actor:'2', target:'0'};
  relay.observeEvent(spawn);
  assert.equal(decode(await a.next()), `System: ${nameB} appeared in the world.`);
  assert.equal(decode(await b.next()), `System: ${nameB} appeared in the world.`);
  assert.equal(relay.clients.get('22').ready, true);
  for (let i = 0; i < 10; i++) relay.observeEvent(spawn);
  b.socket.write(`SAY ${Buffer.from('I am here', 'utf8').toString('base64')}\n`);
  // A heartbeat must not add either another presence line or a technical event.
  assert.equal(decode(await a.next()), `${nameB}: I am here`);
  assert.equal(await a.next(), `BUBBLE ${logicalSim} ${Buffer.from('I am here', 'utf8').toString('base64')}`);
  assert.equal(decode(await b.next()), `${nameB}: I am here`);
  assert.equal(await b.next(), `BUBBLE ${logicalSim} ${Buffer.from('I am here', 'utf8').toString('base64')}`);
  assert.deepEqual(a.players, [`PLAYER ${logicalSim} ${Buffer.from(nameB).toString('base64')}`]);
  assert.deepEqual(b.players, a.players);
  a.socket.destroy(); assert.match(decode(await b.next()), /left/);
  const reconnected = await connect(address.port, '11-111');
  assert.match(decode(await reconnected.next()), /is ready/);
  assert.equal(await reconnected.next(), `WELCOME ${nameA}`); assert.match(decode(await reconnected.next()), /loading/); await b.next();
  // A known player's name is replayed to a newly connected overlay.
  reconnected.socket.write(`SAY ${Buffer.from('roster').toString('base64')}\n`);
  await reconnected.next(); await b.next();
  assert.ok(reconnected.players.includes(`PLAYER ${logicalSim} ${Buffer.from(nameB).toString('base64')}`));
  reconnected.socket.destroy(); b.socket.destroy(); await new Promise(resolve => relay.server.close(resolve));
  console.log('Chat: names, presence, UTF-8, events, deduplicated spawn, 64-bit logical bubble and reconnection verified');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
