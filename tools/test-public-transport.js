const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const http = require('node:http');
const {createNetworkServer, PROTOCOL} = require('./network-server');
const {request} = require('./network-client');
const {openHttpTunnel} = require('./direct-link/tunnel');
const {startHostBridge, startClientBridge} = require('./direct-link/transport-bridge');
const {invitation, parseInvitation} = require('./direct-link-session');

function rawHttpStatus(port, path, secret, method = 'GET', body = Buffer.alloc(0)) {
  return new Promise((resolve, reject) => {
    const request = http.request({host: '127.0.0.1', port, path, method,
      headers: {'x-ts3mp-bridge-key': secret, 'content-length': body.length}}, response => {
      response.resume(); response.once('end', () => resolve(response.statusCode));
    });
    request.once('error', reject);
    request.end(body);
  });
}

function localFile(serverUrl, path, token) {
  return new Promise((resolve, reject) => {
    http.get(new URL(path, serverUrl), {headers: {Authorization: `Bearer ${token}`}}, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.once('end', () => resolve({status: response.statusCode, bytes: Buffer.concat(chunks)}));
    }).once('error', reject);
  });
}

function lineFrom(port, line, expected, {hold = false} = {}) {
  return new Promise((resolve, reject) => {
    const socket = net.connect({host: '127.0.0.1', port});
    let text = '', settled = false;
    const timeout = setTimeout(() => finish(Error(`Timeout waiting for ${expected}.`)), 15000);
    function finish(error, value) {
      if (settled) return;
      settled = true; clearTimeout(timeout);
      if (error || !hold) socket.destroy();
      error ? reject(error) : resolve(hold ? socket : value);
    }
    socket.once('connect', () => socket.write(line));
    socket.on('data', bytes => {
      text += bytes.toString('utf8');
      if (text.includes(expected)) finish(null, text);
    });
    socket.once('error', finish);
    socket.once('close', () => {if (!settled) finish(Error(`Socket closed before ${expected}.`));});
  });
}

async function run() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ts3-public-transport-'));
  const world = path.join(directory, 'fixture.sims3');
  fs.mkdirSync(world);
  fs.writeFileSync(path.join(world, 'Meta.data'), 'temporary transport fixture');
  const compatibility = {game: 'test', mod: 'test', bridge: 'test', overlay: 'test', content: 'test'};
  let server, host, tunnel, client;
  try {
    server = createNetworkServer({host: '127.0.0.1', httpPort: 0, eventPort: 0, chatPort: 0,
      worldDirectory: world, storageDirectory: path.join(directory, 'storage'), compatibility});
    const ports = await server.listen();
    host = await startHostBridge({httpPort: ports.http.port, eventPort: ports.event.port, chatPort: ports.chat.port});
    const denied = await fetch(`http://127.0.0.1:${host.port}/status`);
    assert.equal(denied.status, 403);
    const browserWithSecret = await fetch(`http://127.0.0.1:${host.port}/status`, {headers: {'x-ts3mp-bridge-key': host.secret}});
    assert.equal(browserWithSecret.status, 403);
    assert.equal(await rawHttpStatus(host.port, '/outside', host.secret), 404);
    assert.equal(await rawHttpStatus(host.port, '/rooms/test/join', host.secret, 'POST', Buffer.alloc(8193)), 413);
    tunnel = await openHttpTunnel(host.port);
    const invite = parseInvitation(invitation(tunnel.url, host.secret, 'test'));
    assert.equal(invite.room, 'test');
    client = await startClientBridge(invite);

    const status = await request(client.serverUrl, '/status');
    assert.equal(status.protocol, PROTOCOL);
    assert.equal(status.eventPort, client.eventPort);
    assert.equal(status.chatPort, client.chatPort);
    const player = await request(client.serverUrl, '/rooms/test/join', {method: 'POST', body: {name: 'TransportTest', compatibility}});
    assert.equal(player.eventPort, client.eventPort);
    assert.equal(player.chatPort, client.chatPort);
    assert.match(player.token, /^[a-f0-9]{64}$/);
    const manifest = await request(client.serverUrl, '/rooms/test/world/manifest', {token: player.token});
    assert.equal(manifest.files.length, 1);
    assert.equal(manifest.files[0].path, 'Meta.data');
    const file = await localFile(client.serverUrl, '/rooms/test/world/files/Meta.data', player.token);
    assert.equal(file.status, 200);
    assert.equal(file.bytes.toString(), 'temporary transport fixture');
    const identity = `${player.playerId}-${player.connectionNonce}`;
    const eventSocket = await lineFrom(client.eventPort, `HELLO ${identity} ${player.token}\n`, 'WELCOME\n', {hold: true});
    try {
      const start = Date.now();
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {eventSocket.off('data', receive); reject(Error('Event PING timed out.'));}, 5000);
        function receive(bytes) {
          if (!bytes.toString().includes('PONG 1\n')) return;
          clearTimeout(timeout); eventSocket.off('data', receive); resolve();
        }
        eventSocket.on('data', receive);
        eventSocket.write('PING 1\n');
      });
      console.log(`Authenticated event PING round trip: ${Date.now() - start} ms.`);
      await lineFrom(client.chatPort, `HELLO ${identity} ${player.token}\n`, 'WELCOME ');
    }
    finally {eventSocket.destroy();}
    console.log('Three real server channels crossed one public HTTPS tunnel: HTTP join/world, event HELLO, chat HELLO.');
    console.log(`Tunnel: ${tunnel.url}; no game launched and no real save exposed.`);
  } finally {
    if (client) await client.close();
    if (tunnel) await tunnel.close();
    if (host) await host.close();
    if (server) await server.close();
    const resolved = path.resolve(directory);
    if (path.dirname(resolved) !== path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith('ts3-public-transport-'))
      throw Error('Unsafe transport fixture cleanup.');
    fs.rmSync(resolved, {recursive: true, force: true});
  }
}

run().catch(error => {console.error(error.stack); process.exitCode = 1;});
