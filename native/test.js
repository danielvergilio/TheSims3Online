const net = require('node:net');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const log = path.join(os.tmpdir(), 'TS3NetworkProbe.log');
const before = fs.existsSync(log) ? fs.statSync(log).size : 0;
const server = net.createServer((socket) => {
  let data = '';
  socket.on('data', (chunk) => {
    data += chunk.toString();
    if (data === 'TS3NET/1 HELLO\n') socket.end('TS3NET/1 WELCOME\n');
  });
});
server.on('error', (error) => { console.error(error.message); process.exitCode = 1; });
server.listen(47633, '127.0.0.1', () => {
  const host = spawn(path.resolve('artifacts/native/test_host.exe'), [path.resolve('artifacts/native/TS3NetworkProbe.asi')], { stdio: 'inherit' });
  host.on('error', (error) => { console.error(error.message); process.exitCode = 1; server.close(); });
  host.on('exit', (code) => {
    const added = fs.existsSync(log) ? fs.readFileSync(log).subarray(before).toString() : '';
    const ok = code === 0 && added.includes(`pid=${host.pid} HANDSHAKE_OK`);
    console.log(added.trim());
    console.log(ok ? 'TESTE TCP NATIVO OK' : 'TESTE TCP NATIVO FALHOU');
    if (!ok) process.exitCode = 1;
    server.close();
  });
});
