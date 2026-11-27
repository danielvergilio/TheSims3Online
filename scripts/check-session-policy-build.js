const path = require('node:path');
const fs = require('node:fs');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const compiler = 'C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe';
const references = ['mscorlib', 'System', 'System.Xml', 'SimIFace', 'ScriptCore', 'Sims3Metadata', 'Sims3GameplaySystems', 'Sims3GameplayObjects', 'Sims3StoreObjects', 'UI'];
const sources = ['Properties/AssemblyInfo.cs', ...fs.readdirSync(path.join(root, 'probe'))
  .filter(name => name.endsWith('.cs') && /partial class Bootstrap/.test(fs.readFileSync(path.join(root, 'probe', name), 'utf8')))];
const result = spawnSync(compiler, ['/nologo', '/target:library', '/platform:x86', '/unsafe', '/nostdlib+', '/noconfig',
  '/out:' + path.join(root, 'artifacts/SessionPolicy-build-check.dll'),
  ...references.map(name => '/reference:' + path.join(root, 'artifacts/references', name + '.dll')),
  ...sources.map(source => path.join(root, 'probe', source)),
], {cwd: root, stdio: 'inherit'});
if (result.error) throw result.error;
process.exitCode = result.status === 0 ? 0 : 1;
