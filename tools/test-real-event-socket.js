const net = require('node:net');
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const pid = process.argv[2];
if (!/^\d+$/.test(pid || '')) throw new Error('Informe o PID do TS3W');
let events = [], child, socketSeen = false;
const server = net.createServer(socket => {
  socketSeen = true;
  socket.setEncoding('utf8');
  let buffer = '', welcomed = false;
  socket.on('error', error => console.error('socket:', error.message));
  socket.on('data', chunk => {
    buffer += chunk;
    if (buffer.length > 8192) return socket.destroy();
    while (buffer.includes('\n')) {
      const end = buffer.indexOf('\n');
      let msg;
      try { msg = JSON.parse(buffer.slice(0, end)); } catch { return socket.destroy(); }
      buffer = buffer.slice(end + 1);
      if (!welcomed && msg.version === 1 && msg.type === 'hello' && msg.source === 'mod-bridge') {
        welcomed = true;
        socket.write('{"version":1,"type":"welcome"}\n');
      } else if (welcomed && msg.version === 1 && msg.type === 'event' && msg.sequence === events.length + 1 && Number.isInteger(msg.eventType) && ['sim','actor','target'].every(k => /^\d+$/.test(msg[k]))) {
        events.push(msg);
        console.log('EVENTO REAL:', JSON.stringify(msg));
        socket.write(JSON.stringify({version: 1, type: 'ack', sequence: msg.sequence}) + '\n');
      } else socket.destroy();
    }
  });
});
server.on('error', err => { console.error(err.message); process.exitCode = 1; });
server.listen(47636, '127.0.0.1', () => {
  child = spawn(path.resolve('artifacts/native/inject_telemetry.exe'), [pid, path.resolve('artifacts/native/TS3ModBridge.dll')], {stdio: 'inherit'});
  child.on('error', err => { console.error(err.message); process.exitCode = 1; server.close(); });
  child.on('close', code => {
    const ok = code === 0 && socketSeen && events.length > 0;
    fs.writeFileSync('artifacts/real-event-socket-result.json', JSON.stringify({pid, ok, injectorExitCode: code, events}, null, 2) + '\n');
    console.log(ok ? 'EVENTO REAL RECEBIDO E CONFIRMADO' : 'TESTE INCOMPLETO OU FALHOU');
    if (!ok) process.exitCode = 1;
    server.close();
  });
});
