const crypto = require('node:crypto');
const {EventEmitter} = require('node:events');

const MAX_MESSAGE = 1024 * 1024;

function frame(opcode, payload = Buffer.alloc(0)) {
  payload = Buffer.from(payload);
  const header = payload.length < 126 ? Buffer.alloc(2) : payload.length <= 65535 ? Buffer.alloc(4) : Buffer.alloc(10);
  header[0] = 0x80 | opcode;
  if (header.length === 2) header[1] = payload.length;
  else if (header.length === 4) {header[1] = 126; header.writeUInt16BE(payload.length, 2);}
  else {header[1] = 127; header.writeBigUInt64BE(BigInt(payload.length), 2);}
  return Buffer.concat([header, payload]);
}

function acceptWebSocket(request, socket, head, expectedProtocol) {
  const key = request.headers['sec-websocket-key'];
  const upgrade = request.headers.upgrade;
  const protocol = request.headers['sec-websocket-protocol'];
  if (typeof key !== 'string' || Buffer.from(key, 'base64').length !== 16 ||
      request.headers['sec-websocket-version'] !== '13' ||
      typeof upgrade !== 'string' || upgrade.toLowerCase() !== 'websocket' ||
      protocol !== expectedProtocol) {socket.destroy(); return null;}
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\nSec-WebSocket-Protocol: ${expectedProtocol}\r\n\r\n`);
  const peer = new EventEmitter();
  let buffer = Buffer.alloc(0), fragments = [], fragmentBytes = 0, fragmentOpcode = 0, closed = false;
  let frameWindow = Date.now(), frameCount = 0;
  peer.send = bytes => !closed && socket.write(frame(2, bytes));
  peer.ping = () => {if (!closed) socket.write(frame(9));};
  peer.close = () => {if (!closed) {closed = true; socket.end(frame(8));}};
  peer.pause = () => socket.pause();
  peer.resume = () => socket.resume();
  peer.onceDrain = callback => socket.once('drain', callback);
  function invalid() {closed = true; socket.destroy();}
  function receive(chunk) {
    buffer = Buffer.concat([buffer, chunk]);
    if (buffer.length > MAX_MESSAGE + 32) {invalid(); return;}
    while (buffer.length >= 2) {
      const now = Date.now();
      if (now - frameWindow >= 1000) {frameWindow = now; frameCount = 0;}
      if (++frameCount > 512) {invalid(); return;}
      const first = buffer[0], second = buffer[1], opcode = first & 0x0f, fin = Boolean(first & 0x80);
      if (first & 0x70 || !(second & 0x80)) {invalid(); return;}
      let length = second & 0x7f, offset = 2;
      if (length === 126) {
        if (buffer.length < 4) return;
        length = buffer.readUInt16BE(2); offset = 4;
      } else if (length === 127) {
        if (buffer.length < 10) return;
        const big = buffer.readBigUInt64BE(2);
        if (big > BigInt(MAX_MESSAGE)) {invalid(); return;}
        length = Number(big); offset = 10;
      }
      if (length > MAX_MESSAGE || buffer.length < offset + 4 + length) return;
      const mask = buffer.subarray(offset, offset + 4), payload = Buffer.from(buffer.subarray(offset + 4, offset + 4 + length));
      buffer = buffer.subarray(offset + 4 + length);
      for (let index = 0; index < payload.length; index++) payload[index] ^= mask[index % 4];
      if (opcode >= 8) {
        if (!fin || length > 125) {invalid(); return;}
        if (opcode === 8) {peer.close(); return;}
        if (opcode === 9) socket.write(frame(10, payload));
        else if (opcode !== 10) {invalid(); return;}
        continue;
      }
      if (opcode === 1 || opcode === 2) {
        if (fragmentOpcode) {invalid(); return;}
        fragmentOpcode = opcode;
      } else if (opcode !== 0 || !fragmentOpcode) {invalid(); return;}
      fragmentBytes += payload.length;
      if (fragmentBytes > MAX_MESSAGE || fragments.length >= 256) {invalid(); return;}
      fragments.push(payload);
      if (fin) {
        const message = Buffer.concat(fragments);
        fragments = []; fragmentBytes = 0; fragmentOpcode = 0;
        peer.emit('message', message);
      }
    }
  }
  socket.on('data', receive);
  socket.on('error', () => {});
  socket.once('close', () => {closed = true; peer.emit('close');});
  if (head?.length) receive(head);
  return peer;
}

module.exports = {acceptWebSocket, frame};
