// Read-only summary of the latest real-game network test, excluding older log bytes.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'artifacts/player-spawn-latest-test.json'), 'utf8'));
if (manifest.transport !== 'network-private-caches') {
  console.log('WAITING: latest test manifest is still legacy/stale.');
  process.exit(0);
}
function tail(file, start, maximum = 1024 * 1024) {
  if (!fs.existsSync(file)) return [];
  const size = fs.statSync(file).size;
  const offset = Math.max(start || 0, size - maximum);
  if (size <= offset) return [];
  const fd = fs.openSync(file, 'r');
  try {
    const buffer = Buffer.alloc(size - offset);
    fs.readSync(fd, buffer, 0, buffer.length, offset);
    return buffer.toString('utf8').split(/\r?\n/).filter(Boolean);
  } finally { fs.closeSync(fd); }
}
const wanted = /FATAL|failed|error=|rich capture|rich command|rich interaction|interaction trace member|lifecycle|network travel|inventory .*applied|player (exported|imported|peer reused|bootstrap|disconnected|select)|network .*enabled|session state enabled|awaiting-player-bootstrap/i;
const since = process.argv.slice(2).find(value => /^\d\d:\d\d:\d\d/.test(value));
const result = {started: manifest.started, sessionId: manifest.sessionId, players: []};
for (const player of manifest.players) {
  const lines = tail(player.logFile, player.logStart).filter(line => !since || line.slice(11, 23) >= since);
  const nativeFile = path.join(process.env.TEMP, `TS3RingBridge-${player.pid}.log`);
  result.players.push({id: player.id, pid: player.pid, latest: lines.at(-1), interesting: lines.filter(line => wanted.test(line)).slice(-28), native: tail(nativeFile, 0, 16000).slice(-4)});
  if (process.argv.includes('--stats')) {
    const native = fs.existsSync(nativeFile) ? fs.readFileSync(nativeFile, 'utf8') : '';
    result.players.at(-1).transportRequests = {
      uploadAccepted: (native.match(/artifact mailbox op=9 result=1 error=0/g) || []).length,
      fetchAccepted: (native.match(/artifact mailbox op=10 result=1 error=0/g) || []).length,
      expectedMissing: (native.match(/artifact mailbox op=10 result=2 error=0/g) || []).length,
      failures: (native.match(/artifact mailbox op=(9|10) result=0/g) || []).length,
      cache: player.cache,
    };
  }
}
const commits = path.join(root, 'artifacts/network-server', manifest.sessionId, 'commits.jsonl');
result.commits = tail(commits, 0, 20000).filter(line => /action-admitted|4294967217/.test(line)).slice(-12);
if (process.argv.includes('--stats')) {
  const store = path.join(root, 'artifacts/network-server', manifest.sessionId, 'artifacts');
  const totals = {files: 0, bytes: 0, categories: {}};
  function count(directory, category = 'families') {
    if (!fs.existsSync(directory)) return;
    for (const entry of fs.readdirSync(directory, {withFileTypes: true})) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) count(file, directory === store ? entry.name : category);
      else if (entry.isFile()) {++totals.files;totals.bytes += fs.statSync(file).size;totals.categories[category] = (totals.categories[category] || 0) + 1;}
    }
  }
  count(store); result.serverArtifacts = totals;
}
console.log(JSON.stringify(result, null, 2));
