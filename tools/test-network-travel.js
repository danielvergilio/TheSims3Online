const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'artifacts', 'NetworkTravelHarness.exe');
const sources = ['tools/tests/NetworkTravelHarness.cs', 'probe/NetworkTravel.cs', 'probe/PlayerRoutingPolicy.cs'];
const compile = spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe',
  ['/nologo', '/out:' + output, ...sources.map(source => path.join(root, source))], { stdio: 'inherit' });
if (compile.error) throw compile.error;
if (compile.status !== 0) process.exit(compile.status || 1);
const test = spawnSync(output, [], { stdio: 'inherit' });
if (test.error) throw test.error;
if (test.status === 0) fs.unlinkSync(output);
process.exit(test.status || 0);
