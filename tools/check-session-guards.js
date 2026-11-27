const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const build = fs.readFileSync(path.join(root, 'tools/build-probe.js'), 'utf8');
const files = new Set(['Properties/AssemblyInfo.cs', 'SessionUiPolicy.cs', 'SessionEventPolicy.cs']);
for (const match of build.matchAll(/path\.join\(root,\s*'probe',\s*'([^']+\.cs)'\)/g)) files.add(match[1]);
const refs = fs.readdirSync(path.join(root, 'artifacts/references')).filter(file => file.endsWith('.dll'));
const result = spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe', [
  '/nologo','/target:library','/platform:x86','/unsafe','/nostdlib+','/noconfig',
  '/out:' + path.join(root,'artifacts/SessionGuards-validation.dll'),
  ...refs.map(file=>'/reference:'+path.join(root,'artifacts/references',file)),
  ...[...files].map(file=>path.join(root,'probe',file)),
],{cwd:root,stdio:'inherit'});
if (result.error) throw result.error;
process.exitCode = result.status === null ? 1 : result.status;
