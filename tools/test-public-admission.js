const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const http = require('node:http');
const net = require('node:net');
const {startHostBridge} = require('./direct-link/transport-bridge');

function listen(server) {
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}
function request(port, route, {method = 'GET', body, key} = {}) {
  return new Promise((resolve, reject) => {
    const bytes = body ? Buffer.from(JSON.stringify(body)) : null;
    const headers = {...(key ? {'x-ts3mp-bridge-key': key} : {}),
      ...(bytes ? {'content-type': 'application/json', 'content-length': bytes.length} : {})};
    const outgoing = http.request({host: '127.0.0.1', port, path: route, method, headers}, response => {
      let text = ''; response.on('data', chunk => text += chunk);
      response.once('end', () => resolve({status: response.statusCode,
        body: text ? JSON.parse(text) : null}));
    });
    outgoing.once('error', reject); outgoing.end(bytes);
  });
}
function ticket(room, key, expiry = Math.floor(Date.now() / 1000) + 60) {
  const unsigned = `v1.${room}.${expiry}.${crypto.randomBytes(16).toString('hex')}`;
  return `${unsigned}.${crypto.createHmac('sha256', Buffer.from(key, 'hex')).update(unsigned).digest('base64url')}`;
}

async function run() {
  const api = http.createServer((req, res) => {res.setHeader('content-type', 'application/json'); res.end('{"ok":true}');});
  const event = net.createServer(), chat = net.createServer();
  const ports = await Promise.all([listen(api), listen(event), listen(chat)]);
  let bridge;
  try {
    bridge = await startHostBridge({httpPort: ports[0], eventPort: ports[1], chatPort: ports[2]});
    const roomId = 'room_0123456789abcdef', signingKey = crypto.randomBytes(32).toString('hex');
    bridge.enablePublicRoom({roomId, signingKey});
    assert.equal((await request(bridge.port, '/status')).status, 403);
    assert.equal((await request(bridge.port, '/__ts3mp/admit', {method: 'POST',
      body: {ticket: ticket(roomId, signingKey, 1)}})).status, 403);
    const forged = ticket(roomId, crypto.randomBytes(32).toString('hex'));
    assert.equal((await request(bridge.port, '/__ts3mp/admit', {method: 'POST',
      body: {ticket: forged}})).status, 403);
    const valid = ticket(roomId, signingKey);
    const admitted = await request(bridge.port, '/__ts3mp/admit', {method: 'POST', body: {ticket: valid}});
    assert.equal(admitted.status, 200);
    assert.match(admitted.body.key, /^[a-f0-9]{64}$/);
    assert.equal((await request(bridge.port, '/__ts3mp/admit', {method: 'POST',
      body: {ticket: valid}})).status, 403);
    assert.equal((await request(bridge.port, '/status', {key: admitted.body.key})).status, 200);
    console.log('Public admission: unsigned, expired and replayed tickets rejected; one signed ticket gets a separate bridge credential.');
  } finally {
    if (bridge) await bridge.close();
    await Promise.all([api, event, chat].map(server => new Promise(resolve => server.close(resolve))));
  }
}
run().catch(error => {console.error(error.stack); process.exitCode = 1;});
