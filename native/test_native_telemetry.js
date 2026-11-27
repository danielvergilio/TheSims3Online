const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const { spawn } = require('node:child_process');
const readline = require('node:readline');
const pid = process.argv[2];
if (!/^\d+$/.test(pid || '')) throw new Error('Informe o PID do TS3W.exe.');
const exe = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin/TS3W.exe';
if (crypto.createHash('sha256').update(fs.readFileSync(exe)).digest('hex') !== '10b2423e2368e161774462b0ef1960231ad0af298d564a7bb6a6e78c5e880609') throw new Error('Executavel nao reconhecido');
const dll = path.resolve('artifacts/native/TS3GameTelemetry.dll');
const server = spawn(process.execPath, ['native/telemetry_receiver.js'], { stdio: ['ignore', 'pipe', 'inherit'] });
let started = false, samples = 0, sourceMatches = false;
server.on('error', (error) => { console.error(error.message); process.exitCode = 1; });
server.on('exit', (code) => { if (!started || (code && code !== 0)) process.exitCode = 1; });
readline.createInterface({ input: server.stdout }).on('line', (line) => {
  console.log(line);
  if (line === `FONTE native-read-only pid=${pid}`) sourceMatches = true;
  if (line.startsWith('RECEBIDO seq=')) samples++;
  if (line.startsWith('TELEMETRY_READY') && !started) {
    started = true;
    const injector = spawn(path.resolve('artifacts/native/inject_telemetry.exe'), [pid, dll], { stdio: 'inherit' });
    injector.on('error', (error) => { console.error(error.message); process.exitCode = 1; server.kill(); });
    injector.on('close', (code) => {
      if (code !== 0 || !sourceMatches || samples !== 5) { console.error('TESTE NATIVO NAO CONFIRMADO'); process.exitCode = 1; }
      else console.log('TESTE NATIVO CONFIRMADO: cinco amostras do PID alvo');
      server.kill();
    });
  }
});
