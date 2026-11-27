const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const executable = 'C:/Program Files (x86)/Microsoft Visual Studio/2022/BuildTools/MSBuild/Current/Bin/MSBuild.exe';
const result = spawnSync(executable, ['probe/TS3MultiplayerObservation.csproj', '/t:Rebuild', '/p:Configuration=Release', '/p:Platform=x86', '/verbosity:diagnostic', '/nologo'], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
if (result.error) throw result.error;
fs.writeFileSync('artifacts/msbuild-audit.log', result.stdout + result.stderr);
const lines = result.stdout.split(/\r?\n/).filter(x => /csc\.exe.*\/nostdlib/i.test(x));
if (result.status !== 0 || lines.length !== 1) { console.error(`Build ou comando do compilador nao confirmado: ${result.status}, ${lines.length}`); process.exit(1); }
const line = lines[0];
for (const name of ['mscorlib.dll', 'SimIFace.dll', 'Sims3GameplaySystems.dll', 'UI.dll']) {
  const match = line.toLowerCase().includes(`artifacts\\references\\${name.toLowerCase()}`);
  console.log(`${name}: ${match ? 'referencia extraida confirmada no comando' : 'NAO CONFIRMADO'}`);
  if (!match) process.exitCode = 1;
}
console.log('Log completo: artifacts/msbuild-audit.log');
