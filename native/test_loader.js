const net = require('node:net');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');

const folder = path.resolve('artifacts/native/loader-test');
fs.mkdirSync(folder, { recursive: true });
for (const [source, name] of [
  [path.resolve('artifacts/native/test_host.exe'), 'test_host.exe'],
  [path.resolve('artifacts/native/TS3NetworkProbe.asi'), 'TS3NetworkProbe.asi'],
  ['C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin/wininet.dll', 'wininet.dll'],
]) fs.copyFileSync(source, path.join(folder, name));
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
  const host = spawn(path.join(folder, 'test_host.exe'), [path.join(folder, 'wininet.dll')], { cwd: folder, stdio: 'inherit' });
  host.on('error', (error) => { console.error(error.message); process.exitCode = 1; server.close(); });
  host.on('exit', (code) => {
    const added = fs.existsSync(log) ? fs.readFileSync(log).subarray(before).toString() : '';
    const ok = code === 0 && added.includes(`pid=${host.pid} HANDSHAKE_OK`);
    console.log(added.trim());
    console.log(ok ? 'TESTE ASI LOADER OK' : 'TESTE ASI LOADER FALHOU');
    if (!ok) process.exitCode = 1;
    server.close();
  });
});
