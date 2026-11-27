const net = require('node:net');
const { spawn } = require('node:child_process');
const readline = require('node:readline');

const pid = process.argv[2];
if (!/^\d+$/.test(pid || '')) throw new Error('Informe o PID do TS3W.exe.');
const socket = net.createConnection({ host: '127.0.0.1', port: 47634 });
socket.setEncoding('utf8');
socket.setTimeout(15000, () => fail('Tempo de resposta esgotado'));
let buffer = '', child, finished = false, childDone = false, sent = 0, acked = 0;
function fail(reason) {
  if (finished) return;
  finished = true;
  console.error(`FALHA: ${reason}`);
  process.exitCode = 1;
  if (child) child.kill();
  socket.destroy();
}
function complete() {
  if (!finished && childDone && sent === 5 && acked === 5) {
    finished = true;
    console.log('TELEMETRY_OK: cinco amostras confirmadas pelo servidor');
    socket.end();
  }
}
socket.on('connect', () => socket.write(JSON.stringify({ version: 1, type: 'hello', source: 'external-read-only' }) + '\n'));
socket.on('error', (error) => fail(error.message));
socket.on('close', () => { if (!finished) fail('Conexao fechada antes da confirmacao'); });
socket.on('data', (chunk) => {
  buffer += chunk;
  if (buffer.length > 4096) return fail('Resposta longa demais');
  while (buffer.includes('\n')) {
    const end = buffer.indexOf('\n');
    let message;
    try { message = JSON.parse(buffer.slice(0, end)); } catch { return fail('Resposta invalida'); }
    buffer = buffer.slice(end + 1);
    if (!message || typeof message !== 'object' || Array.isArray(message)) return fail('Resposta invalida');
    if (message.version === 1 && message.type === 'welcome' && !child) {
      child = spawn(process.execPath, ['native/inspect_simulator.js', pid], { stdio: ['ignore', 'pipe', 'inherit'] });
      child.on('error', (error) => fail(error.message));
      readline.createInterface({ input: child.stdout }).on('line', (line) => {
        const match = /^amostra=(\d+) candidato_tick=(\d+)$/.exec(line);
        if (!match) return;
        const sequence = Number(match[1]);
        if (sequence !== sent + 1 || sequence > 5) return fail('Sequencia de amostras invalida');
        sent = sequence;
        socket.write(JSON.stringify({ version: 1, type: 'tick', sequence, value: match[2] }) + '\n');
        console.log(`ENVIADO seq=${sequence} tick=${match[2]}`);
      });
      child.on('close', (code) => { if (code !== 0) return fail(`Observador terminou com codigo ${code}`); childDone = true; complete(); });
    } else if (message.version === 1 && message.type === 'ack' && message.sequence === acked + 1 && message.sequence <= sent) {
      acked++;
      complete();
    } else return fail('Resposta inesperada');
  }
});
