const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const references = path.join(root, 'artifacts/references');
const result = spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe', [
  '/nologo', '/target:library', '/platform:x86', '/unsafe', '/nostdlib+', '/noconfig', '/nowarn:0649',
  '/out:' + path.join(root, 'artifacts/WorldClock-EA-compile.dll'),
  ...fs.readdirSync(references).filter(name => name.endsWith('.dll')).map(name => '/reference:' + path.join(references, name)),
  path.join(root, 'tools/tests/WorldClockCompileFixture.cs'), path.join(root, 'probe/SessionClock.cs'),
], {stdio: 'inherit'});
if (result.error) throw result.error;
if (result.status === 0) console.log('World clock production code compiled against actual extracted EA assemblies.');
process.exitCode = result.status || 0;
