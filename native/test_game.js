const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const os = require('node:os');

const bin = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin';
const source = path.resolve('artifacts/native/TS3NetworkProbe.asi');
const destination = path.join(bin, 'TS3NetworkProbe.asi');
const hash = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
try {
  fs.copyFileSync(source, destination, fs.constants.COPYFILE_EXCL);
  console.log(`Sonda instalada: ${destination}`);
} catch (error) {
  if (error.code !== 'EEXIST' || hash(source) !== hash(destination)) {
    console.error(`Instalacao interrompida, arquivo preservado: ${error.message}`);
    process.exit(1);
  }
  console.log('Sonda identica ja instalada.');
}
const log = path.join(os.tmpdir(), 'TS3NetworkProbe.log');
const before = fs.existsSync(log) ? fs.statSync(log).size : 0;
let finished = false;
let gamePid;
const server = net.createServer((socket) => {
  let data = '';
  socket.setTimeout(5000, () => socket.destroy());
  socket.on('error', (error) => console.error(error.message));
  socket.on('data', (chunk) => {
    data += chunk.toString();
    if (data.length > 256) return socket.destroy();
    if (data === 'TS3NET/1 HELLO\n') {
      console.log('Jogo enviou HELLO; respondendo WELCOME.');
      socket.end('TS3NET/1 WELCOME\n');
      setTimeout(finish, 1500);
    }
  });
});
let timer;
function finish() {
  if (finished) return;
  finished = true;
  clearTimeout(timer);
  const added = fs.existsSync(log) ? fs.readFileSync(log).subarray(before).toString() : '';
  console.log(added.trim());
  const ok = gamePid && added.includes(`pid=${gamePid} HANDSHAKE_OK`);
  console.log(ok ? 'TESTE NO JOGO: HANDSHAKE OK' : 'TESTE NO JOGO: NAO CONFIRMADO');
  if (!ok) process.exitCode = 1;
  server.close();
}
server.on('error', (error) => { console.error(`Servidor: ${error.message}`); process.exitCode = 1; });
server.listen(47633, '127.0.0.1', () => {
  console.log('Servidor local iniciado; abrindo TS3W.exe.');
  const game = spawn(path.join(bin, 'TS3W.exe'), [], { cwd: bin, detached: true, stdio: 'ignore' });
  gamePid = game.pid;
  console.log(`PID iniciado: ${gamePid}`);
  game.on('error', (error) => { console.error(`Jogo: ${error.message}`); finish(); });
  game.unref();
  timer = setTimeout(finish, 90000);
});
