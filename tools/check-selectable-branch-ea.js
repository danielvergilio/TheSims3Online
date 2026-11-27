const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'probe/InteractionDecisionSync.cs'), 'utf8');
const value = source.match(/value = (0\.999[0-9]+); \/\/ Valid IRandom double/);
if (!value) throw new Error('Production selectable adapter value not found');
const executable = path.join(root, 'artifacts/SelectableBranchEA-tests.exe');
const build = spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe', [
  '/nologo', '/target:exe', '/out:' + executable,
  ...['SimIFace', 'Sims3GameplaySystems', 'Sims3GameplayObjects', 'UI'].map(name => '/reference:' + path.join(root, 'artifacts/references', name + '.dll')),
  path.join(root, 'tools/tests/SelectableBranchEAHarness.cs'),
], {cwd: root, stdio: 'inherit'});
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status || 1);
const test = spawnSync(executable, [path.join(root, 'artifacts/references'), value[1]], {cwd: root, stdio: 'inherit'});
if (test.error) throw test.error;
process.exitCode = test.status === 0 ? 0 : 1;
