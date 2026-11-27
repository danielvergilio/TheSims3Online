const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const root = path.resolve(__dirname, '..');
const s3pe = process.env.TS3_S3PE_DIR || 'C:/Program Files/s3pe';
const compiler = 'C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe';
const output = path.join(root, 'artifacts/create-probe-package.exe');
const references = ['s3pi.Interfaces.dll', 's3pi.Package.dll', 's3pi.ScriptResource.dll', 's3pi.NameMapResource.dll']
  .map(name => path.join(s3pe, name));
for (const file of [compiler, ...references]) if (!fs.existsSync(file)) throw Error(`Dependencia ausente: ${file}`);
fs.mkdirSync(path.dirname(output), {recursive: true});
const result = spawnSync(compiler, ['/nologo', '/target:exe', '/platform:x86', '/out:' + output,
  ...references.map(file => '/reference:' + file), path.join(root, 'tools/create-probe-package.cs')],
  {cwd: root, stdio: 'inherit'});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status || 1);
console.log(`Empacotador compilado: ${output}`);
