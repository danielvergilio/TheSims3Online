const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'tools/build-probe.js'), 'utf8');
const sources = new Set(['Properties/AssemblyInfo.cs', 'InventoryWireCodec.cs', 'NetworkInventory.cs', 'NetworkTravel.cs', 'InteractionDecisionSync.cs']);
for (const match of source.matchAll(/path\.join\(root,\s*'probe',\s*'([^']+\.cs)'\)/g)) sources.add(match[1]);
const references = fs.readdirSync(path.join(root, 'artifacts/references')).filter(file => file.endsWith('.dll'));
const built = spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe', [
  '/nologo', '/target:library', '/unsafe', '/platform:x86', '/nostdlib+', '/noconfig',
  '/out:' + path.join(root, 'artifacts/NetworkInventory-validation.dll'),
  ...references.map(file => '/reference:' + path.join(root, 'artifacts/references', file)),
  ...[...sources].map(file => path.join(root, 'probe', file)),
], {cwd: root, stdio: 'inherit'});
if (built.error) throw built.error;
process.exitCode = built.status === null ? 1 : built.status;
