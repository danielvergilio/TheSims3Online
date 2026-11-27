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
  assert.match(nameA, /^Jogador-\d{6}$/); assert.match(decode(await a.next()), /carregando/);
  const b = await connect(address.port, '22-222');
  assert.match(decode(await b.next()), /carregando/);
  const nameB = (await b.next()).replace('WELCOME ', ''); assert.notEqual(nameA, nameB);
  assert.match(decode(await a.next()), /carregando/); assert.match(decode(await b.next()), /carregando/);
  relay.observeEvent({source:'11-999',eventType:0xfffffff2});
  assert.match(decode(await a.next()), /pronto/); assert.match(decode(await b.next()), /pronto/);
  relay.observeConnection('11-999', true);
  assert.match(decode(await a.next()), /ponte de jogo/); assert.match(decode(await b.next()), /ponte de jogo/);
  relay.observeEvent({source:'11-999',eventType:0xffffffde,sim:'152'});
  a.socket.write(`SAY ${Buffer.from('Olá, vizinho!','utf8').toString('base64')}\n`);
  assert.equal(decode(await a.next()), `${nameA}: Olá, vizinho!`);
  assert.equal(await a.next(), `BUBBLE 152 ${Buffer.from('Olá, vizinho!','utf8').toString('base64')}`);
  assert.equal(decode(await b.next()), `${nameA}: Olá, vizinho!`);
  assert.equal(await b.next(), `BUBBLE 152 ${Buffer.from('Olá, vizinho!','utf8').toString('base64')}`);
  relay.observeEvent({source:'22-888',eventType:0xfffffff4});
  assert.match(decode(await a.next()), /enfileirou uma interacao/); assert.match(decode(await b.next()), /enfileirou uma interacao/);
  b.socket.write(`SAY ${Buffer.from('sem sim', 'utf8').toString('base64')}\n`);
  assert.equal(decode(await a.next()), `${nameB}: sem sim`);
  assert.equal(decode(await b.next()), `${nameB}: sem sim`);
  assert.match(decode(await b.next()), /selecione um Sim/);
  const logicalSim = String(0x5453335000000000n + 2n);
  const spawn = {source:'22-888', eventType:0xffffffd0, sim:logicalSim, actor:'2', target:'0'};
  relay.observeEvent(spawn);
  assert.equal(decode(await a.next()), `Sistema: ${nameB} apareceu no mundo.`);
  assert.equal(decode(await b.next()), `Sistema: ${nameB} apareceu no mundo.`);
  assert.equal(relay.clients.get('22').ready, true);
  for (let i = 0; i < 10; i++) relay.observeEvent(spawn);
  b.socket.write(`SAY ${Buffer.from('cheguei', 'utf8').toString('base64')}\n`);
  // A heartbeat must not add either another presence line or a technical event.
  assert.equal(decode(await a.next()), `${nameB}: cheguei`);
  assert.equal(await a.next(), `BUBBLE ${logicalSim} ${Buffer.from('cheguei', 'utf8').toString('base64')}`);
  assert.equal(decode(await b.next()), `${nameB}: cheguei`);
  assert.equal(await b.next(), `BUBBLE ${logicalSim} ${Buffer.from('cheguei', 'utf8').toString('base64')}`);
  assert.deepEqual(a.players, [`PLAYER ${logicalSim} ${Buffer.from(nameB).toString('base64')}`]);
  assert.deepEqual(b.players, a.players);
  a.socket.destroy(); assert.match(decode(await b.next()), /saiu/);
  const reconnected = await connect(address.port, '11-111');
  assert.match(decode(await reconnected.next()), /esta pronto/);
  assert.equal(await reconnected.next(), `WELCOME ${nameA}`); assert.match(decode(await reconnected.next()), /carregando/); await b.next();
  // A known player's name is replayed to a newly connected overlay.
  reconnected.socket.write(`SAY ${Buffer.from('roster').toString('base64')}\n`);
  await reconnected.next(); await b.next();
  assert.ok(reconnected.players.includes(`PLAYER ${logicalSim} ${Buffer.from(nameB).toString('base64')}`));
  reconnected.socket.destroy(); b.socket.destroy(); await new Promise(resolve => relay.server.close(resolve));
  console.log('Chat: nomes, presenca, UTF-8, eventos, spawn sem duplicacao, bubble logico de 64 bits e reconexao validados');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
