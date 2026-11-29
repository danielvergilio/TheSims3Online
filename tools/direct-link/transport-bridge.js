const crypto = require('node:crypto');
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const {acceptWebSocket} = require('./websocket-server');
const {validatePlayerPackage} = require('../player-package-guard');

function listen(server, port = 0) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {server.off('error', reject); resolve(server.address().port);});
  });
}

function closeServer(server) {
  return new Promise(resolve => server.listening ? server.close(resolve) : resolve());
}

function verifyPublicTicket(ticket, room, seen) {
  const match = /^v1\.(room_[a-f0-9]{16})\.(\d{10})\.([a-f0-9]{32})\.([A-Za-z0-9_-]{43})$/.exec(ticket || '');
  if (!room || !match || match[1] !== room.roomId || seen.has(match[3])) return false;
  const now = Math.floor(Date.now() / 1000), expiry = Number(match[2]);
  if (expiry < now || expiry > now + 120) return false;
  const signed = ticket.slice(0, ticket.lastIndexOf('.'));
  const expected = crypto.createHmac('sha256', Buffer.from(room.signingKey, 'hex')).update(signed).digest();
  const actual = Buffer.from(match[4], 'base64url');
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) return false;
  seen.add(match[3]);
  return true;
}

function publicAdmission(origin, ticket) {
  return new Promise((resolve, reject) => {
    const bytes = Buffer.from(JSON.stringify({ticket}));
    const request = https.request({hostname: origin.hostname, port: origin.port || 443,
      path: '/__ts3mp/admit', method: 'POST', timeout: 15000,
      headers: {'content-type': 'application/json', 'content-length': bytes.length}}, response => {
      let body = '', size = 0;
      response.on('data', chunk => {
        size += chunk.length;
        if (size > 2048) {response.destroy(); reject(Error('Public admission response too large.'));}
        else body += chunk;
      });
      response.once('end', () => {
        try {
          const value = JSON.parse(body);
          if (response.statusCode !== 200 || !/^[a-f0-9]{64}$/.test(value.key))
            throw Error('Public admission denied.');
          resolve(value.key);
        } catch (error) {reject(error);}
      });
    });
    request.once('timeout', () => request.destroy(Error('Public admission timed out.')));
    request.once('error', reject);
    request.end(bytes);
  });
}

async function startHostBridge({httpPort, eventPort, chatPort, secret = crypto.randomBytes(32).toString('hex')} = {}) {
  for (const port of [httpPort, eventPort, chatPort])
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Host bridge requires three local TCP ports.');
  if (!/^[a-f0-9]{64}$/.test(secret)) throw Error('Invalid bridge secret.');
  const sockets = new Set(), admittedKeys = new Set(), seenTickets = new Set();
  let publicRoom = null;
  let activeHttp = 0, activeChannels = 0;
  const browserRequest = request => Boolean(request.headers.origin ||
    Object.keys(request.headers).some(key => key.startsWith('sec-fetch-')));
  const routeAllowed = (method, url) => {
    if (typeof url !== 'string' || url.length > 1024 || !url.startsWith('/') || url.startsWith('//') || url.includes('?') || url.includes('#')) return false;
    if (method === 'GET' && url === '/status') return true;
    const match = /^\/rooms\/[a-zA-Z0-9_-]{1,64}\/(.+)$/.exec(url);
    if (!match) return false;
    const route = match[1];
    if (method === 'POST') return route === 'join' || route === 'leave';
    if (method === 'GET') return route === 'recovery' || route === 'world/manifest' || route.startsWith('world/files/') || route.startsWith('artifacts/');
    return method === 'PUT' && route.startsWith('artifacts/');
  };
  const server = http.createServer((request, response) => {
    if (request.method === 'POST' && request.url === '/__ts3mp/admit') {
      if (browserRequest(request) || !publicRoom || admittedKeys.size >= 2 ||
          Number(request.headers['content-length']) > 1024) {response.writeHead(403); response.end(); return;}
      let body = '', size = 0;
      request.on('data', chunk => {
        size += chunk.length;
        if (size > 1024) request.destroy(); else body += chunk;
      });
      request.on('end', () => {
        try {
          const ticket = JSON.parse(body).ticket;
          if (!verifyPublicTicket(ticket, publicRoom, seenTickets)) throw Error('invalid-ticket');
          const key = crypto.randomBytes(32).toString('hex'); admittedKeys.add(key);
          response.writeHead(200, {'content-type': 'application/json', 'cache-control': 'no-store'});
          response.end(JSON.stringify({key}));
        } catch {response.writeHead(403); response.end();}
      });
      return;
    }
    const key = request.headers['x-ts3mp-bridge-key'];
    if (browserRequest(request) || (key !== secret && !admittedKeys.has(key))) {
      response.writeHead(403); response.end(); return;
    }
    if (!routeAllowed(request.method, request.url)) {response.writeHead(404); response.end(); return;}
    if (activeHttp >= 16) {response.writeHead(503); response.end(); return;}
    const maximum = request.method === 'PUT' ?
      (request.url.endsWith('.package') ? 2 : 4) * 1024 * 1024 :
      request.method === 'POST' ? 8192 : 0;
    const announced = request.headers['content-length'];
    if (announced !== undefined && (!/^\d+$/.test(announced) || Number(announced) > maximum)) {
      response.writeHead(413); response.end(); return;
    }
    activeHttp++;
    response.once('close', () => activeHttp--);
    const headers = {...request.headers, host: `127.0.0.1:${httpPort}`};
    delete headers['x-ts3mp-bridge-key'];
    const upstream = http.request({hostname: '127.0.0.1', port: httpPort, path: request.url, method: request.method, headers}, result => {
      response.writeHead(result.statusCode, result.headers);
      result.pipe(response);
    });
    upstream.on('error', () => {if (!response.headersSent) response.writeHead(502); response.end();});
    let received = 0;
    request.on('data', bytes => {received += bytes.length; if (received > maximum) {upstream.destroy(); request.destroy();}});
    request.on('error', () => upstream.destroy());
    request.pipe(upstream);
  });
  server.on('upgrade', (request, socket, head) => {
    const targetPort = request.url === '/__ts3mp/event' ? eventPort : request.url === '/__ts3mp/chat' ? chatPort : null;
    const protocol = request.headers['sec-websocket-protocol'];
    const key = typeof protocol === 'string' && protocol.startsWith('ts3mp.') ? protocol.slice(6) : '';
    if (request.headers.origin || !targetPort || (key !== secret && !admittedKeys.has(key)) || activeChannels >= 4) {socket.destroy(); return;}
    activeChannels++;
    socket.pause();
    sockets.add(socket);
    socket.once('close', () => {sockets.delete(socket); activeChannels--;});
    const target = net.connect({host: '127.0.0.1', port: targetPort});
    sockets.add(target);
    target.once('close', () => sockets.delete(target));
    target.once('connect', () => {
      const peer = acceptWebSocket(request, socket, head, `ts3mp.${key}`);
      if (!peer) {target.destroy(); return;}
      const keepalive = setInterval(() => peer.ping(), 30000); keepalive.unref();
      let windowStart = Date.now(), windowBytes = 0, windowLines = 0;
      peer.on('message', bytes => {
        const now = Date.now();
        if (now - windowStart >= 1000) {windowStart = now; windowBytes = 0; windowLines = 0;}
        windowBytes += bytes.length;
        for (const byte of bytes) if (byte === 10) windowLines++;
        if (windowBytes > 2 * 1024 * 1024 || windowLines > (targetPort === chatPort ? 30 : 500)) {peer.close(); return;}
        if (!target.write(bytes)) peer.pause(), target.once('drain', () => peer.resume());
      });
      target.on('data', bytes => {if (!peer.send(bytes)) target.pause(), peer.onceDrain(() => target.resume());});
      peer.once('close', () => {clearInterval(keepalive); target.destroy();});
      target.once('close', () => peer.close());
      socket.resume();
    });
    target.once('error', () => {socket.destroy();});
  });
  server.maxConnections = 32;
  server.requestTimeout = 120000;
  server.headersTimeout = 15000;
  const port = await listen(server);
  return {server, port, secret,
    enablePublicRoom(room) {
      if (!/^room_[a-f0-9]{16}$/.test(room?.roomId || '') || !/^[a-f0-9]{64}$/.test(room?.signingKey || ''))
        throw Error('Invalid public room admission configuration.');
      publicRoom = {roomId: room.roomId, signingKey: room.signingKey};
    },
    disablePublicRoom() {publicRoom = null;},
    close: async () => {
    for (const socket of sockets) socket.destroy();
    await closeServer(server);
  }};
}

async function startClientBridge({publicUrl, secret, ticket = null, httpPort = 0, eventPort = 0, chatPort = 0, onLog = () => {}} = {}) {
  const origin = new URL(publicUrl);
  if (origin.protocol !== 'https:' || origin.pathname !== '/' || origin.search || origin.hash ||
      !(ticket ? /^v1\.room_[a-f0-9]{16}\.\d{10}\.[a-f0-9]{32}\.[A-Za-z0-9_-]{43}$/.test(ticket) :
        /^[a-f0-9]{64}$/.test(secret))) throw Error('Client bridge requires an HTTPS origin and valid credential.');
  if (ticket) secret = await publicAdmission(origin, ticket);
  const sockets = new Set(), websockets = new Set();
  function rawChannel(name) {
    const server = net.createServer(socket => {
      sockets.add(socket); socket.once('close', () => sockets.delete(socket));
      socket.pause(); socket.setNoDelay(true);
      const ws = new WebSocket(`${origin.href.replace(/^https:/, 'wss:')}__ts3mp/${name}`, `ts3mp.${secret}`);
      websockets.add(ws); ws.binaryType = 'arraybuffer';
      ws.onopen = () => {if (socket.destroyed) ws.close(); else socket.resume();};
      ws.onmessage = event => {if (!socket.destroyed) socket.write(Buffer.from(event.data));};
      ws.onerror = () => socket.destroy();
      ws.onclose = () => {websockets.delete(ws); socket.destroy();};
      socket.on('data', bytes => {
        if (ws.readyState !== WebSocket.OPEN || ws.bufferedAmount > 4 * 1024 * 1024) {socket.destroy(); return;}
        ws.send(bytes);
      });
      socket.once('close', () => {if (ws.readyState === WebSocket.OPEN) ws.close();});
      socket.on('error', () => {});
    });
    return server;
  }
  const event = rawChannel('event'), chat = rawChannel('chat');
  const localEventPort = await listen(event, eventPort);
  const localChatPort = await listen(chat, chatPort);
  const api = http.createServer((request, response) => {
    if (!request.url?.startsWith('/') || request.url.startsWith('//')) {response.writeHead(400); response.end(); return;}
    const headers = {...request.headers, host: origin.host, 'x-ts3mp-bridge-key': secret};
    const upstream = https.request({hostname: origin.hostname, port: origin.port || 443, path: request.url,
      method: request.method, headers}, result => {
      onLog({type: 'public-http', method: request.method, path: request.url, status: result.statusCode});
      const playerPackage = request.method === 'GET' && result.statusCode === 200 &&
        /^\/rooms\/[a-zA-Z0-9_-]{1,64}\/artifacts\/.+\.package$/.test(request.url);
      if (playerPackage) {
        (async () => {
          const chunks = []; let size = 0;
          for await (const chunk of result) {
            size += chunk.length;
            if (size > 2 * 1024 * 1024) throw Error('player-package-size');
            chunks.push(chunk);
          }
          const bytes = Buffer.concat(chunks);
          validatePlayerPackage(bytes);
          const responseHeaders = {...result.headers, 'content-length': bytes.length};
          delete responseHeaders['transfer-encoding'];
          response.writeHead(200, responseHeaders); response.end(bytes);
        })().catch(() => {if (!response.headersSent) response.writeHead(502); response.end();});
        return;
      }
      const rewrite = request.url === '/status' || /^\/rooms\/[a-zA-Z0-9_-]+\/join$/.test(request.url);
      if (!rewrite || !String(result.headers['content-type'] || '').includes('application/json')) {
        response.writeHead(result.statusCode, result.headers); result.pipe(response); return;
      }
      const chunks = []; let size = 0;
      result.on('data', chunk => {
        size += chunk.length;
        if (size > 2 * 1024 * 1024) result.destroy(Error('Bridge JSON response too large.'));
        else chunks.push(chunk);
      });
      result.on('end', () => {
        try {
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          if (result.statusCode >= 200 && result.statusCode < 300) {
            body.eventPort = localEventPort; body.chatPort = localChatPort;
          }
          const bytes = Buffer.from(JSON.stringify(body));
          const responseHeaders = {...result.headers, 'content-length': bytes.length};
          delete responseHeaders['transfer-encoding'];
          response.writeHead(result.statusCode, responseHeaders); response.end(bytes);
        } catch {response.writeHead(502); response.end();}
      });
      result.on('error', () => {if (!response.headersSent) response.writeHead(502); response.end();});
    });
    upstream.on('error', error => {onLog({type: 'public-http-error', method: request.method, path: request.url, error: error.code || error.message});
      if (!response.headersSent) response.writeHead(502); response.end();});
    request.on('error', () => upstream.destroy());
    request.pipe(upstream);
  });
  const localHttpPort = await listen(api, httpPort);
  return {httpPort: localHttpPort, eventPort: localEventPort, chatPort: localChatPort,
    serverUrl: `http://127.0.0.1:${localHttpPort}`, close: async () => {
      for (const ws of websockets) if (ws.readyState === WebSocket.OPEN) ws.close();
      for (const socket of sockets) socket.destroy();
      await Promise.all([api, event, chat].map(closeServer));
    }};
}

module.exports = {startHostBridge, startClientBridge};
