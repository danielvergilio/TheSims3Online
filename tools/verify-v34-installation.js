const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const net = require('node:net');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
function assertGameClosed() {
  for (const name of ['TS3W.exe', 'TS3.exe']) {
    const list = execFileSync('tasklist.exe', ['/FI', `IMAGENAME eq ${name}`, '/FO', 'CSV', '/NH'], {encoding: 'utf8', windowsHide: true});
    if (list.toLowerCase().includes(`"${name.toLowerCase()}"`)) throw Error(`O jogo precisa permanecer fechado: ${name}`);
  }
}
function probe(port, expected) {
  return new Promise((resolve, reject) => {
    const socket = net.connect({host: '127.0.0.1', port});
    let buffer = '', done = false;
    function finish(error) {
      if (done) return;
      done = true; socket.destroy();
      if (error) reject(error); else resolve(expected);
    }
    socket.setTimeout(1500, () => finish(Error(`Relay ${port}: timeout`)));
    socket.on('error', finish);
    socket.on('connect', () => socket.write('PING\n'));
    socket.on('data', data => {
      buffer += data.toString('utf8');
      if (buffer.includes('\n')) finish(buffer.split('\n')[0] === expected ? null : Error(`Relay ${port}: versão diferente`));
    });
    socket.on('end', () => { if (!done) finish(Error(`Relay ${port}: resposta incompleta`)); });
  });
}
async function main() {
  assertGameClosed();
  const bin = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin';
  const profiles = [
    path.join(process.env.USERPROFILE, 'Documents/Electronic Arts/The Sims 3'),
    path.join(root, 'artifacts/second-game/Documents/Electronic Arts/The Sims 3'),
  ];
  const checks = [
    ...profiles.map(profile => ({source: path.join(root, 'artifacts/TS3MultiplayerObservation-v34.package'), target: path.join(profile, 'Mods/Packages/TS3MultiplayerObservation.package')})),
    {source: path.join(root, 'artifacts/native/TS3RingBridge.asi'), target: path.join(bin, 'TS3RingBridge.asi')},
    {source: path.join(root, 'artifacts/native/TS3ChatOverlay-real.asi'), target: path.join(bin, 'TS3ChatOverlay.asi')},
  ];
  for (const check of checks) {
    check.sha256 = hash(check.source);
    if (hash(check.target) !== check.sha256) throw Error(`Instalação divergente: ${check.target}`);
  }
  const relayVersions = await Promise.all([probe(47637, 'TS3-EVENT-RELAY/7'), probe(47638, 'TS3-CHAT-RELAY/1')]);
  assertGameClosed();
  const report = {verifiedAtUtc: new Date().toISOString(), gameClosedAtVerification: true, gameLaunchedByVerification: false, relayVersions, checks};
  const output = path.join(root, 'artifacts/v34-installation-verification.json');
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
