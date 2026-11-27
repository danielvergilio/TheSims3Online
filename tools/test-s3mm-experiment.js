const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {compile} = require('./build-s3mm-experiment');
const {directory, sha256} = require('./prepare-s3mm-experiment');

const root = path.resolve(__dirname, '..');
const sources = ['probe/S3MMRoutingObserver.cs', 'tools/tests/S3MMRoutingObserverStubs.cs', 'tools/tests/S3MMRoutingObserverHarness.cs'];
const executable = path.join(directory, 'observer-harness.exe');
try {
  fs.mkdirSync(directory, {recursive: true});
  compile(['/target:exe', '/platform:x86', '/out:' + executable, ...sources.map(file => path.join(root, file))]);
  const result = spawnSync(executable, [], {encoding: 'utf8', cwd: root});
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(`Harness falhou (${result.status}).`);
  const validation = {scope: 'behavioral harness with stubs; not TS3/S3MM runtime', passed: true,
    output: result.stdout.trim(), sources: sources.map(file => ({file, sha256: sha256(fs.readFileSync(path.join(root, file)))}))};
  fs.writeFileSync(path.join(directory, 'observer-validation.json'), JSON.stringify(validation, null, 2) + '\n');
} catch (error) {console.error(error.message); process.exitCode = 1;}
