const { spawnSync } = require('node:child_process');
const path = require('node:path');

const pid = process.argv[2];
if (!/^\d+$/.test(pid || '')) throw new Error('Uso: node scripts/inject-autoload-hook.js PID');
const injector = path.resolve('artifacts/native/inject_telemetry.exe');
const dll = path.resolve('artifacts/native/TS3AutoLoadHook.dll');
const result = spawnSync(injector, [pid, dll], { stdio: 'inherit' });
process.exit(result.status === null ? 1 : result.status);
