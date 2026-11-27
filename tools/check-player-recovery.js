const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const builder = fs.readFileSync(path.join(root, 'tools/build-probe.js'), 'utf8');
const files = new Set(['Properties/AssemblyInfo.cs', 'PlayerRecovery.cs', 'ServerCoordination.cs']);
for (const match of builder.matchAll(/path\.join\(root,\s*'probe',\s*'([^']+\.cs)'\)/g)) files.add(match[1]);
const references = fs.readdirSync(path.join(root, 'artifacts/references')).filter(name => name.endsWith('.dll'));
const result = spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe', [
  '/nologo', '/target:library', '/platform:x86', '/unsafe', '/nostdlib+', '/noconfig',
  '/out:' + path.join(root, 'artifacts/PlayerRecovery-compile.dll'),
  ...references.map(name => '/reference:' + path.join(root, 'artifacts/references', name)),
  ...[...files].map(name => path.join(root, 'probe', name)),
], {cwd: root, stdio: 'inherit'});
if (result.error) throw result.error;
process.exitCode = result.status === null ? 1 : result.status;
