const { spawnSync } = require('node:child_process');
const path = require('node:path');
const refs = ['artifacts/simcore/28EE9D383A73463E.dll', 'artifacts/simcore/342EE04373CF1E1C.dll', 'artifacts/scripts/C356DF69B70ADD42.dll', 'artifacts/scripts/78CF6CF5304D0C4F.dll', 'artifacts/gameplay/03D6C8D903CE868C.dll', 'artifacts/gameplay/F7C3ADE896D4E765.dll'];
const args = ['/nologo', '/target:library', '/platform:x86', '/nostdlib+', '/noconfig', '/out:' + path.resolve('artifacts/TS3TutorialCheck.dll'), ...refs.map(x => '/reference:' + path.resolve(x)), path.resolve('probe/TutorialCheck.cs')];
const r = spawnSync('C:\\Windows\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe', args, {stdio:'inherit'});
if (r.error) throw r.error;
process.exit(r.status ?? 1);
