const { spawnSync } = require('node:child_process');
const path = require('node:path');
const out = path.resolve('artifacts/native/BridgeInteropTest.exe');
const compile = spawnSync('C:\\Windows\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe', ['/nologo', '/platform:x86', '/out:' + out, path.resolve('probe/BridgeInteropTest.cs')], { stdio: 'inherit' });
if (compile.error || compile.status !== 0) { console.error(compile.error || 'Compilacao falhou'); process.exit(1); }
const test = spawnSync(out, [], { stdio: 'inherit' });
if (test.error) { console.error(test.error); process.exit(1); }
process.exit(test.status ?? 1);
