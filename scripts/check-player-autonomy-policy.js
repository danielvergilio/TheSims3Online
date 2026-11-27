const path = require('node:path');
const {spawnSync} = require('node:child_process');

const root = path.resolve(__dirname, '..');
const compiler = 'C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe';
const executable = path.join(root, 'artifacts/PlayerAutonomyPolicy-tests.exe');
const build = spawnSync(compiler, ['/nologo', '/target:exe', '/out:' + executable,
  path.join(root, 'probe/PlayerAutonomyPolicy.cs'),
  path.join(root, 'tools/tests/PlayerAutonomyPolicyHarness.cs'),
], {cwd: root, stdio: 'inherit'});
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status || 1);

const test = spawnSync(executable, [], {cwd: root, stdio: 'inherit'});
if (test.error) throw test.error;
process.exitCode = test.status === 0 ? 0 : 1;
