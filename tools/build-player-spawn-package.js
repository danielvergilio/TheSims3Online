const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const artifacts = path.join(root, 'artifacts');
const option = process.argv.slice(2);
let requestedOutput = null, withoutNoIntro = false;
for (let index = 0; index < option.length; index++) {
  if (option[index] === '--output' && option[index + 1]) requestedOutput = option[++index];
  else if (option[index] === '--without-nointro') withoutNoIntro = true;
  else throw Error('Uso: node .\\tools\\build-player-spawn-package.js [--output artifacts/CAMINHO.package] [--without-nointro]');
}
const output = requestedOutput ? path.resolve(root, requestedOutput) : path.join(artifacts, 'TS3MultiplayerObservation-v35.package');
if (!output.toLowerCase().endsWith('.package') || !output.startsWith(artifacts + path.sep))
  throw Error('O package de saida deve ficar dentro de artifacts/.');
function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(`Build falhou: ${command} (${result.status})`);
}
run(process.execPath, [path.join(root, 'tools/build-probe.js')]);
run(process.execPath, [path.join(root, 'tools/build-package-helper.js')]);
// The builder refuses an existing output. Preserve every compiled iteration.
fs.mkdirSync(path.dirname(output), {recursive: true});
if (fs.existsSync(output)) fs.renameSync(output, output + '.' + Date.now() + '.bak');
run(path.join(root, 'artifacts/create-probe-package.exe'), [
  path.join(root, 'artifacts/TS3MultiplayerObservation.dll'),
  path.join(root, 'probe/TS3MultiplayerObservation.Bootstrap.xml'),
  output,
  'TS3MultiplayerObservation.Bootstrap',
]);
if (!withoutNoIntro) require('./embed-nointro').embedNoIntro(output);
console.log(`Pacote de spawn: ${output}`);
