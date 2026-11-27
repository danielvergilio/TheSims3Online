const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const buildSource = fs.readFileSync(path.join(root, 'tools/build-probe.js'), 'utf8');
const sources = new Set(['Properties/AssemblyInfo.cs', 'InteractionDecisionSync.cs', 'InteractionTrace.cs']);
for (const match of buildSource.matchAll(/path\.join\(root,\s*'probe',\s*'([^']+\.cs)'\)/g)) sources.add(match[1]);
for (const name of fs.readdirSync(path.join(root, 'probe')))
  if (name.endsWith('.cs') && !/(Test|Harness|Tutorial)/i.test(name)) sources.add(name);
const references = fs.readdirSync(path.join(root, 'artifacts/references')).filter(name => name.endsWith('.dll'));
const build = spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe', [
  '/nologo', '/target:library', '/platform:x86', '/unsafe', '/nostdlib+', '/noconfig',
  '/out:' + path.join(root, 'artifacts/InteractionDecisionSync-compile.dll'),
  ...references.map(name => '/reference:' + path.join(root, 'artifacts/references', name)),
  ...[...sources].map(name => path.join(root, 'probe', name)),
], {cwd: root, stdio: 'inherit'});
if (build.error) throw build.error;
process.exitCode = build.status === null ? 1 : build.status;
