const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const compile = spawnSync('cmd.exe', ['/d', '/c', 'native\\build_network_transport_test.cmd'], { cwd: root, stdio: 'inherit' });
if (compile.error) throw compile.error;
if (compile.status !== 0) process.exit(compile.status || 1);
const token = 'a'.repeat(64), identity = '731000001-361234567890';
const bytes = Buffer.alloc(131089); for (let i = 0; i < bytes.length; ++i) bytes[i] = (i * 17 + 3) & 255;
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const cache = fs.mkdtempSync(path.join(os.tmpdir(), 'ts3-native-network-'));
const session = path.join(cache, 'private-client', 'same-server-session'); fs.mkdirSync(session, { recursive: true });
const stored = new Map([['player-2.package', bytes], ['actions/retry-download.wire', bytes]]);
let uploads = 0, heartbeats = 0, redirected = 0, retryUploads = 0, retryDownloads = 0;
const server = http.createServer(async (request, response) => {
  if (request.headers.authorization !== `Bearer ${token}`) { response.writeHead(401).end(); return; }
  assert.ok(request.url.startsWith('/rooms/native-room/artifacts/'));
  const key = request.url.slice('/rooms/native-room/artifacts/'.length);
  if (key === 'actions/redirect.wire') { response.writeHead(302, { Location: `http://127.0.0.1:${server.address().port}/stolen` }).end(); return; }
  if (key === 'stolen') { ++redirected; response.writeHead(500).end(); return; }
  if (key === 'actions/too-large.wire') { response.writeHead(200, { 'Content-Length': 4 * 1024 * 1024 + 1, 'X-Content-SHA256': '0'.repeat(64) }).end(); return; }
  if (key === 'actions/bad-sha.wire') { const value = Buffer.from('corrupt'); response.writeHead(200, { 'Content-Length': value.length, 'X-Content-SHA256': '0'.repeat(64) }).end(value); return; }
  if (key === 'actions/retry-download.wire' && ++retryDownloads === 1) { response.writeHead(502).end(); return; }
  if (request.method === 'PUT') {
    const chunks = []; for await (const chunk of request) chunks.push(chunk);
    const value = Buffer.concat(chunks); assert.equal(request.headers['x-content-sha256'], digest(value)); assert.deepEqual(value, bytes);
    if (stored.has(key)) assert.deepEqual(stored.get(key), value);
    stored.set(key, value); ++uploads;
    if (key === 'actions/retry-upload.wire') { ++retryUploads; response.writeHead(retryUploads === 1 ? 502 : 200).end(); return; }
    if (uploads === 1) await new Promise(resolve => setTimeout(resolve, 1100));
    response.writeHead(201).end(); return;
  }
  const value = stored.get(key);
  if (!value) { response.writeHead(404).end(); return; }
  response.writeHead(200, { 'Content-Length': value.length, 'X-Content-SHA256': digest(value) }).end(value);
});
const relay = net.createServer(socket => {
  socket.setEncoding('utf8'); let buffer = '', joined = false;
  socket.on('data', chunk => {
    buffer += chunk;
    while (buffer.includes('\n')) {
      const index = buffer.indexOf('\n'), line = buffer.slice(0, index); buffer = buffer.slice(index + 1);
      if (!joined) { assert.equal(line, `HELLO ${identity} ${token}`); joined = true; socket.write('WELCOME\n'); }
      else { assert.match(line, /^PING \d+$/); ++heartbeats; socket.write(line.replace('PING', 'PONG') + '\n'); }
    }
  });
  socket.on('error', () => {});
});
const listen = instance => new Promise((resolve, reject) => { instance.once('error', reject); instance.listen(0, '127.0.0.1', resolve); });
async function run() {
  try {
    await listen(server); await listen(relay);
    const env = { ...process.env, TS3_MP_SERVER_URL: `http://localhost:${server.address().port}`, TS3_MP_ROOM_ID: 'native-room',
      TS3_MP_AUTH_TOKEN: token, TS3_MP_CLIENT_ID: '731000001', TS3_MP_CONNECTION_NONCE: '361234567890', TS3_MP_SERVER_HOST: 'localhost',
      TS3_MP_EVENT_PORT: String(relay.address().port), TS3_MP_CHAT_PORT: '47648', TS3_MP_SESSION_DIR: session,
      TS3_MP_SPAWN: '1', TS3_MP_PLAYER_ID: 'player-1', TS3_MP_PLAYER_SLOT: '1' };
    const result = await new Promise((resolve, reject) => {
      const process = spawn(path.join(root, 'artifacts/native/test_network_transport.exe'), [], { cwd: root, env, stdio: 'inherit' });
      const timeout = setTimeout(() => { process.kill(); reject(Error('Native transport harness exceeded30s')); }, 30000);
      process.once('error', reject); process.once('exit', code => { clearTimeout(timeout); resolve(code); });
    });
    assert.equal(result, 0); assert.equal(uploads, 4); assert.equal(retryUploads, 2); assert.equal(retryDownloads, 2);
    assert.ok(heartbeats >= 10); assert.equal(redirected, 0);
    assert.deepEqual(fs.readFileSync(path.join(session, 'player-2.package')), bytes);
    console.log(`Native HTTP fixture: ${heartbeats} heartbeats during slow upload; SHA256/raw package exact; no external cache access.`);
  } finally { await Promise.all([new Promise(resolve => server.close(resolve)), new Promise(resolve => relay.close(resolve))]); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
