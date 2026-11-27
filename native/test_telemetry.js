const { spawn } = require('node:child_process');
const readline = require('node:readline');
const pid = process.argv[2];
if (!/^\d+$/.test(pid || '')) throw new Error('Informe o PID do TS3W.exe.');
const server = spawn(process.execPath, ['native/telemetry_receiver.js'], { stdio: ['ignore', 'pipe', 'inherit'] });
let started = false;
server.on('error', (error) => { console.error(error.message); process.exitCode = 1; });
server.on('exit', (code) => { if (!started || (code && code !== 0)) process.exitCode = 1; });
readline.createInterface({ input: server.stdout }).on('line', (line) => {
  console.log(line);
  if (line.startsWith('TELEMETRY_READY') && !started) {
    started = true;
    const bridge = spawn(process.execPath, ['native/telemetry_bridge.js', pid], { stdio: 'inherit' });
    bridge.on('error', (error) => { console.error(error.message); process.exitCode = 1; server.kill(); });
    bridge.on('close', (code) => { if (code !== 0) process.exitCode = 1; server.kill(); });
  }
});
