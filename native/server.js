const net = require('node:net');

const server = net.createServer((socket) => {
  let pending = '';
  socket.setEncoding('utf8');
  socket.setTimeout(5000, () => socket.destroy());
  socket.on('error', (error) => console.error(`Conexao: ${error.message}`));
  socket.on('data', (chunk) => {
    pending += chunk;
    if (pending.length > 256) return socket.destroy();
    if (!pending.includes('\n')) return;
    if (pending === 'TS3NET/1 HELLO\n') {
      console.log('HELLO recebido; enviando WELCOME');
      socket.end('TS3NET/1 WELCOME\n');
    } else socket.destroy();
  });
});
server.on('error', (error) => { console.error(`Servidor: ${error.message}`); process.exitCode = 1; });
server.listen(47633, '127.0.0.1', () => console.log('Servidor aguardando em 127.0.0.1:47633'));
