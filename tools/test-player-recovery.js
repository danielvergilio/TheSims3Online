const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'artifacts/PlayerRecoveryHarness.exe');
const benchmarking = process.argv.includes('--benchmark'), sourceIndex = process.argv.indexOf('--source');
const production = sourceIndex < 0 ? path.join(root, 'probe/PlayerRecovery.cs') : path.resolve(process.argv[sourceIndex + 1]);
const result = spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe', ['/nologo', '/unsafe', ...(benchmarking ? ['/define:PLAYER_RECOVERY_PERF'] : []), '/out:' + output,
  path.join(root, 'tools/tests/PlayerRecoveryHarness.cs'), production], {stdio: 'inherit'});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status || 1);
const test = spawnSync(output, [], {stdio: benchmarking ? 'pipe' : 'inherit', encoding: 'utf8'});
if (test.error) throw test.error;
if (benchmarking) {
  process.stdout.write(test.stdout || ''); process.stderr.write(test.stderr || '');
  if (test.status === 0) fs.writeFileSync(path.join(root, sourceIndex < 0 ? 'artifacts/performance-player-recovery.txt' : 'artifacts/performance-player-recovery-before.txt'), test.stdout, 'utf8');
}
if (test.status === 0) fs.unlinkSync(output);
process.exit(test.status || 0);
