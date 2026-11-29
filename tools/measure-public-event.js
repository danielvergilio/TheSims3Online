const net = require('node:net');
const port = Number(process.argv[2]);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Provide local event bridge port.');
async function ping() {
  return new Promise((resolve, reject) => {
    const start = performance.now();
    const socket = net.connect({host: '127.0.0.1', port});
    const timer = setTimeout(() => {socket.destroy(); reject(Error('Event ping timed out.'));}, 15000);
    socket.once('connect', () => socket.write('PING\n'));
    socket.once('data', data => {clearTimeout(timer); socket.destroy();
      const response = data.toString().trim();
      if (!/^TS3-(?:EVENT|CHAT)-RELAY\/\d+$/.test(response)) reject(Error(`Unexpected relay response: ${response.slice(0, 40)}`));
      else resolve({latencyMs: Math.round(performance.now() - start), response});
    });
    socket.once('error', error => {clearTimeout(timer); reject(error);});
  });
}
(async () => {for (let i = 0; i < 5; i++) console.log(`Relay ping ${i + 1}: ${JSON.stringify(await ping())}`);})()
  .catch(error => {console.error(error.message); process.exitCode = 1;});
