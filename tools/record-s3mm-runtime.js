const fs = require('node:fs');
const path = require('node:path');
const {directory, sha256} = require('./prepare-s3mm-experiment');

function record(label) {
  if (!/^[a-z0-9-]{1,48}$/.test(label || '')) throw Error('Informe um rotulo novo com letras minusculas, numeros e hifens.');
  const root = path.resolve(__dirname, '..');
  const installation = JSON.parse(fs.readFileSync(path.join(directory, 'installation.json'), 'utf8'));
  if (installation.status !== 'installed') throw Error('Recibo de instalacao ativa necessario para resolver o log.');
  const logFile = path.join(installation.s3mmDirectory, 'S3MM.log');
  const raw = fs.readFileSync(logFile);
  const lines = raw.toString('utf8').replace(/\0/g, '').split(/\r?\n/);
  const observerLines = lines.filter(line => line.includes('TS3MP_S3MM '));
  const runs = {};
  for (const line of observerLines) {
    const match = /TS3MP_S3MM run=([^ ]+) (.*)$/.exec(line);
    if (!match) continue;
    const run = runs[match[1]] ||= {ready: [], samples: [], summaries: []};
    if (match[2].startsWith('ready ')) run.ready.push(line);
    else if (match[2].startsWith('sample ')) run.samples.push(line);
    else if (match[2].startsWith('summary ')) run.summaries.push(line);
  }
  const destination = path.join(directory, 'runtime', label);
  if (fs.existsSync(destination)) throw Error(`Snapshot existente; preservado: ${destination}`);
  fs.mkdirSync(destination, {recursive: true});
  fs.writeFileSync(path.join(destination, 'S3MM.log'), raw, {flag: 'wx'});
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'artifacts/player-spawn-latest-test.json'), 'utf8'));
  const players = [];
  for (const player of manifest.players) {
    const bytes = fs.readFileSync(player.logFile).subarray(player.logStart);
    const name = `player-${player.playerId}.log`;
    fs.writeFileSync(path.join(destination, name), bytes, {flag: 'wx'});
    players.push({playerId: player.playerId, pid: player.pid, log: name, sha256: sha256(bytes),
      fatalLines: bytes.toString('utf8').split(/\r?\n/).filter(line => /FATAL/.test(line))});
  }
  const build = JSON.parse(fs.readFileSync(path.join(directory, 'build.json'), 'utf8'));
  const report = {recordedAt: new Date().toISOString(), sessionId: manifest.sessionId, scope: 'shared S3MM log and current multiplayer session logs; samples alone are not universal compatibility',
    rawContainsNul: raw.includes(0), rawSha256: sha256(raw), build, runs, players,
    hookLines: lines.filter(line => /TS3MP\.S3MM(?:Build|Routing)Observer.*hooks requested/.test(line)),
    errorLines: lines.filter(line => /\[(ERROR|FATAL)\]|REFUSED/.test(line)),
    observedForwardedSamples: observerLines.filter(line => / sample /.test(line) && /completed=True/.test(line)
      && (!/callbacks=/.test(line) || /callbacks=1 /.test(line))).length};
  fs.writeFileSync(path.join(destination, 'report.json'), JSON.stringify(report, null, 2) + '\n', {flag: 'wx'});
  console.log(JSON.stringify({snapshot: path.relative(root, destination), runs: Object.keys(runs).length,
    forwardedSamples: report.observedForwardedSamples, hookLines: report.hookLines, sharedLogContainsNul: report.rawContainsNul,
    errors: report.errorLines, fatalCount: players.reduce((sum, player) => sum + player.fatalLines.length, 0)}, null, 2));
  return report;
}

if (require.main === module) {try {record(process.argv[2]);} catch (error) {console.error(error.message); process.exitCode = 1;}}
module.exports = {record};
