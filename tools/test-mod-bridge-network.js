const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');
let received = [];
const server = net.createServer((socket) => {
  let buffer = '', welcomed = false;
  socket.setEncoding('utf8');
  socket.on('error', (error) => console.error(error.message));
  socket.on('data', (chunk) => {
    buffer += chunk;
    if (buffer.length > 4096) return socket.destroy();
    while (buffer.includes('\n')) {
      const end = buffer.indexOf('\n'); let msg;
      try { msg = JSON.parse(buffer.slice(0, end)); } catch { return socket.destroy(); }
      buffer = buffer.slice(end + 1);
      if (!welcomed && msg.version === 1 && msg.type === 'hello' && msg.source === 'mod-bridge') {
        welcomed = true; socket.write('{"version":1,"type":"welcome"}\n');
      } else if (welcomed && msg.version === 1 && msg.type === 'event' && msg.sequence === received.length + 1) {
        received.push(msg);
        console.log(`EVENTO seq=${msg.sequence} tipo=${msg.eventType} sim=${msg.sim} ator=${msg.actor} alvo=${msg.target}`);
        socket.write(JSON.stringify({ version: 1, type: 'ack', sequence: msg.sequence }) + '\n');
      } else return socket.destroy();
    }
  });
});
server.on('error', (error) => { console.error(error.message); process.exitCode = 1; });
server.listen(47636, '127.0.0.1', () => {
  const host = spawn(path.resolve('artifacts/native/BridgeInteropTest.exe'), ['network'], { stdio: 'inherit' });
  host.on('error', (error) => { console.error(error.message); process.exitCode = 1; server.close(); });
  host.on('close', (code) => {
    const ok = code === 0 && received.length === 2 && received[0].sim === '18446744073709551600' && received[1].eventType === 3;
    console.log(ok ? 'REDE DA PONTE VALIDADA' : 'REDE DA PONTE FALHOU');
    if (!ok) process.exitCode = 1;
    server.close();
  });
});
