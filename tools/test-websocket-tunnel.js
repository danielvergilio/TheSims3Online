const http = require('node:http');
const crypto = require('node:crypto');
const {openHttpTunnel} = require('./direct-link/tunnel');

async function run() {
  const server = http.createServer((_request, response) => {response.writeHead(404); response.end();});
  server.on('upgrade', (request, socket) => {
    socket.on('error', () => {});
    const key = request.headers['sec-websocket-key'];
    if (request.url !== '/ws' || typeof key !== 'string') {socket.destroy(); return;}
    const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    socket.write(Buffer.from([0x81, 0x02, 0x4f, 0x4b]));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let tunnel;
  try {
    tunnel = await openHttpTunnel(server.address().port);
    const url = tunnel.url.replace(/^https:/, 'wss:') + '/ws';
    const received = await new Promise((resolve, reject) => {
      const socket = new WebSocket(url);
      const timeout = setTimeout(() => {socket.close(); reject(Error('WebSocket tunnel timed out.'));}, 10000);
      socket.onmessage = event => {clearTimeout(timeout); socket.close(); resolve(event.data);};
      socket.onerror = () => {clearTimeout(timeout); reject(Error('WebSocket upgrade failed.'));};
    });
    if (received !== 'OK') throw Error(`Unexpected tunnel frame: ${received}`);
    console.log(`WebSocket upgrade and frame crossed HTTPS tunnel: ${tunnel.url}`);
  } finally {
    if (tunnel) await tunnel.close();
    await new Promise(resolve => server.close(resolve));
  }
}

run().catch(error => {console.error(error.stack); process.exitCode = 1;});
