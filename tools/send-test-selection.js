const net = require('node:net');
const sim = process.argv[2];
if (!/^\d+$/.test(sim || '')) throw Error('Informe o SimDescriptionId observado');
const session = `${process.pid}-${Date.now()}`;
const socket = net.createConnection({host: '127.0.0.1', port: 47637});
socket.setEncoding('utf8');
let buffer = '', phase = 0;
const timer = setTimeout(() => { console.error('Tempo limite'); socket.destroy(); process.exitCode = 1; }, 5000);
socket.on('connect', () => socket.write(`HELLO ${session}\n`));
socket.on('error', error => { console.error(error.message); process.exitCode = 1; clearTimeout(timer); });
socket.on('data', chunk => {
  buffer += chunk;
  while (buffer.includes('\n')) {
    const i = buffer.indexOf('\n'); const line = buffer.slice(0, i); buffer = buffer.slice(i + 1);
    if (phase === 0 && line === 'WELCOME') { phase++; socket.write(`EVENT ${session} 0 2 ${sim} 0 0\n`); }
    else if (phase === 1 && line === `ACK ${session} 0`) { console.log(`Selecao de teste aceita: sim=${sim}`); clearTimeout(timer); socket.end(); }
    else { console.error('Resposta inesperada:', line); process.exitCode = 1; clearTimeout(timer); socket.destroy(); }
  }
});
