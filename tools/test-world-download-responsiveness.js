const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const assert = require('node:assert/strict');
const {createNetworkServer} = require('./network-server');
const {sha256} = require('./network-artifact-store');

async function run() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ts3-world-io-'));
  const world = path.join(directory, 'world'); fs.mkdirSync(world);
  const filename = path.join(world, 'Meta.data'), data = Buffer.from('canonical world'); fs.writeFileSync(filename, data);
  const compatibility = Object.fromEntries(['game', 'mod', 'bridge', 'overlay', 'content'].map(key => [key, sha256(key)]));
  const server = createNetworkServer({httpPort: 0, eventPort: 0, chatPort: 0, worldDirectory: world, storageDirectory: path.join(directory, 'server'), compatibility});
  const addresses = await server.listen(), url = `http://127.0.0.1:${addresses.http.port}`;
  const join = body => fetch(url + '/rooms/test/join', {method: 'POST', body: JSON.stringify({name: 'Test', compatibility, ...body})}).then(async response => {assert.equal(response.status, 201); return response.json();});
  const player = await join({});
  const socket = net.connect({host: '127.0.0.1', port: addresses.event.port}); socket.setEncoding('utf8'); socket.on('error', () => {});
  let buffer = ''; const lines = [], waiters = [];
  socket.on('data', value => {buffer += value; while (buffer.includes('\n')) {const end = buffer.indexOf('\n'), line = buffer.slice(0, end); buffer = buffer.slice(end + 1); if (waiters.length) waiters.shift()(line); else lines.push(line);}});
  const command = value => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('Relay response deadline exceeded.')), 2000);
    const receive = line => {clearTimeout(timer); resolve(line);};
    if (lines.length) receive(lines.shift()); else waiters.push(receive);
    socket.write(value + '\n');
  });
  await new Promise((resolve, reject) => {socket.once('connect', resolve); socket.once('error', reject);});
  assert.equal(await command(`HELLO ${player.playerId}-${player.connectionNonce} ${player.token}`), 'WELCOME');
  const originalRead = fs.promises.readFile;
  let release = () => {}, entered, held, reads = 0, checks = 0;
  const check = (value, message) => {assert.ok(value, message); ++checks;};
  function gateRead() {
    let notify; entered = new Promise(resolve => {notify = resolve;});
    held = new Promise(resolve => {release = resolve;});
    fs.promises.readFile = async function(file, ...args) {
      if (path.resolve(String(file)) === filename) {++reads; notify(); await held;}
      return originalRead.call(this, file, ...args);
    };
  }
  const waitEntered = () => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error('World download did not reach the asynchronous reader.')), 2000);
    entered.then(() => {clearTimeout(timer); resolve();});
  });
  try {
    gateRead(); let completed = false;
    const download = fetch(url + '/rooms/test/world/files/Meta.data', {headers: {Authorization: `Bearer ${player.token}`}}).then(async response => {completed = true; return {response, bytes: Buffer.from(await response.arrayBuffer())};});
    await waitEntered();
    for (let index = 0; index < 12; ++index) {assert.equal(await command(`PING ${index}`), `PONG ${index}`); ++checks;}
    check(!completed && reads === 1, 'relay heartbeats complete while world disk read is still pending');
    release(); const first = await download;
    check(first.response.status === 200 && first.bytes.equals(data) && first.response.headers.get('x-content-sha256') === sha256(data), 'async world delivery retains exact bytes and SHA');
    gateRead();
    const revoked = fetch(url + '/rooms/test/world/files/Meta.data', {headers: {Authorization: `Bearer ${player.token}`}});
    await waitEntered();
    const left = await fetch(url + '/rooms/test/leave', {method: 'POST', headers: {Authorization: `Bearer ${player.token}`}}); await left.arrayBuffer();
    release(); const denied = await revoked;
    check(denied.status === 401, 'credentials revoked during disk IO cannot receive a delayed world response'); await denied.arrayBuffer();
    const resumed = await join({resumeKey: player.resumeKey});
    gateRead();
    const changed = fetch(url + '/rooms/test/world/files/Meta.data', {headers: {Authorization: `Bearer ${resumed.token}`}});
    await waitEntered(); fs.writeFileSync(filename, 'mutated baseline'); release();
    const rejected = await changed;
    check(rejected.status === 503, 'baseline changes during async IO are still rejected by SHA'); await rejected.arrayBuffer();
    console.log(`World download responsiveness: ${checks} checks passed; 12 real TCP PONGs during gated disk IO, exact SHA, revoked credentials and changed baseline.`);
  } finally {
    release(); fs.promises.readFile = originalRead; socket.destroy(); await server.close();
    const resolved = path.resolve(directory);
    if (path.dirname(resolved) !== path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith('ts3-world-io-')) throw Error('Unsafe fixture cleanup.');
    fs.rmSync(resolved, {recursive: true, force: true});
  }
}
run().catch(error => {console.error(error.stack); process.exitCode = 1;});
