const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
for (const [command, args] of [
  ['cmd.exe', ['/d', '/c', 'native\\build_base_game_filter_test.cmd']],
  [path.join(root, 'artifacts/native/test_base_game_filter.exe'), []],
]) {
  const result = spawnSync(command, args, {cwd: root, stdio: 'inherit'});
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}
