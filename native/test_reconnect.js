const net = require('node:net');
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const { spawn } = require('node:child_process');
const pid = process.argv[2];
if (!/^\d+$/.test(pid || '')) throw new Error('Informe o PID do TS3W.exe');
const exe = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin/TS3W.exe';
if (crypto.createHash('sha256').update(fs.readFileSync(exe)).digest('hex') !== '10b2423e2368e161774462b0ef1960231ad0af298d564a7bb6a6e78c5e880609') throw new Error('Versao desconhecida');
let connections = 0, count = 0, matched = false;
const sockets = new Set();
const server = net.createServer((socket) => {
  sockets.add(socket); socket.on('close', () => sockets.delete(socket));
  socket.on('error', (error) => console.error(error.message));
  socket.setEncoding('utf8');
  let buffer = '', hello = false, sequence = 1, index = 0, closing = false;
  socket.on('data', (chunk) => {
    if (closing) return;
    buffer += chunk;
    if (buffer.length > 4096) return socket.destroy();
    while (buffer.includes('\n')) {
      const end = buffer.indexOf('\n'); let msg;
      try { msg = JSON.parse(buffer.slice(0, end)); } catch { return socket.destroy(); }
      buffer = buffer.slice(end + 1);
      if (!msg || typeof msg !== 'object') return socket.destroy();
      if (!hello && msg.version === 1 && msg.type === 'hello' && msg.source === 'native-persistent' && msg.pid === Number(pid)) {
        hello = true; matched = true; index = ++connections;
        console.log(`CONEXAO ${index} pid=${msg.pid}`);
        socket.write('{"version":1,"type":"welcome"}\n');
      } else if (hello && msg.version === 1 && msg.type === 'tick' && msg.sequence === sequence &&
                 typeof msg.value === 'string' && /^(0|[1-9]\d{0,19})$/.test(msg.value) && BigInt(msg.value) <= 18446744073709551615n) {
        ++count; console.log(`AMOSTRA conexao=${index} seq=${sequence} tick=${msg.value}`);
        if (index === 1 && sequence === 2) {
          closing = true;
          console.log('INTERRUPCAO PROPOSITAL');
          socket.end(JSON.stringify({ version: 1, type: 'ack', sequence }) + '\n');
        } else socket.write(JSON.stringify({ version: 1, type: 'ack', sequence }) + '\n');
        sequence++;
        if (closing) return;
      } else return socket.destroy();
    }
  });
});
server.on('error', (error) => { console.error(error.message); process.exitCode = 1; });
server.listen(47635, '127.0.0.1', () => {
  console.log('RECEPTOR PRONTO 127.0.0.1:47635');
  const injector = spawn(path.resolve('artifacts/native/inject_telemetry.exe'), [pid, path.resolve('artifacts/native/TS3PersistentTelemetry.dll')], { stdio: 'inherit' });
  injector.on('error', (error) => { console.error(error.message); process.exitCode = 1; server.close(); });
  injector.on('close', (code) => {
    const ok = code === 0 && matched && connections >= 2 && count >= 4;
    console.log(ok ? 'RECONEXAO CONFIRMADA' : 'RECONEXAO NAO CONFIRMADA');
    if (!ok) process.exitCode = 1;
    for (const socket of sockets) socket.destroy();
    server.close();
  });
});
