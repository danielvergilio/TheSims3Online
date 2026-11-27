const { spawn, execFileSync } = require('node:child_process');
const path = require('node:path');
const { resolveSave, gameArguments, gameEnvironment } = require('../tools/game-startup');

const bin = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin';
const exe = `${bin}/TS3W.exe`;

async function main() {
  const existing = execFileSync('tasklist.exe', ['/FI', 'IMAGENAME eq TS3W.exe', '/FO', 'CSV', '/NH'], {encoding:'utf8'});
  if (/"TS3W\.exe"/i.test(existing)) throw Error('Ja existe uma instancia TS3W; nao sera aberta outra.');
  const save = resolveSave(path.join(process.env.USERPROFILE, 'Documents'));
  const game = spawn(exe, gameArguments(save), {
    cwd: bin,
    detached: true,
    stdio: 'ignore',
    windowsVerbatimArguments: true,
    argv0: `"${exe}"`,
    env: gameEnvironment(),
  });
  game.once('error', error => { console.error(error.message); process.exitCode = 1; });
  console.log(JSON.stringify({pid:game.pid,save,args:gameArguments(save),injection:false,uiInput:false}));
  await new Promise(resolve => game.once('exit', (code, signal) => {
    console.log(JSON.stringify({pid:game.pid,exitCode:code,signal}));
    resolve();
  }));
}

main().catch(error => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
