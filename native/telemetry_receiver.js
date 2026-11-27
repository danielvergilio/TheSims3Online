const net = require('node:net');

const server = net.createServer((socket) => {
  let buffer = '';
  let expected = 1;
  let hello = false;
  socket.setEncoding('utf8');
  socket.setTimeout(10000, () => socket.destroy());
  socket.on('error', (error) => console.error(`Conexao: ${error.message}`));
  socket.on('data', (chunk) => {
    buffer += chunk;
    if (buffer.length > 4096) return socket.destroy();
    while (buffer.includes('\n')) {
      const end = buffer.indexOf('\n');
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + 1);
      let message;
      try { message = JSON.parse(line); } catch { return socket.destroy(); }
      if (!message || typeof message !== 'object' || Array.isArray(message)) return socket.destroy();
      if (!hello && message.version === 1 && message.type === 'hello' && ['external-read-only', 'native-read-only'].includes(message.source)) {
        hello = true;
        console.log(`FONTE ${message.source} pid=${message.pid ?? 'externo'}`);
        socket.write(JSON.stringify({ version: 1, type: 'welcome' }) + '\n');
      } else if (hello && message.version === 1 && message.type === 'tick' && message.sequence === expected &&
                 typeof message.value === 'string' && /^(0|[1-9]\d{0,19})$/.test(message.value) && BigInt(message.value) <= 18446744073709551615n) {
        console.log(`RECEBIDO seq=${message.sequence} tick=${message.value}`);
        socket.write(JSON.stringify({ version: 1, type: 'ack', sequence: expected++ }) + '\n');
      } else return socket.destroy();
    }
  });
});
server.on('error', (error) => { console.error(`Servidor: ${error.message}`); process.exitCode = 1; });
server.listen(47634, '127.0.0.1', () => console.log('TELEMETRY_READY 127.0.0.1:47634'));
