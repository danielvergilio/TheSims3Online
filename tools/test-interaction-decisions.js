const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'artifacts', 'InteractionDecisionHarness.exe');
fs.mkdirSync(path.dirname(output), {recursive: true});
const result = spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe', [
  '/nologo', '/unsafe', '/out:' + output,
  path.join(root, 'probe', 'InteractionDecisionSync.cs'),
  path.join(root, 'probe', 'InteractionTrace.cs'),
  path.join(root, 'tools', 'tests', 'InteractionDecisionHarness.cs'),
], {cwd: root, stdio: 'inherit'});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status || 1);
const test = spawnSync(output, [], {cwd: root, stdio: 'inherit'});
if (test.error) throw test.error;
process.exitCode = test.status === null ? 1 : test.status;
