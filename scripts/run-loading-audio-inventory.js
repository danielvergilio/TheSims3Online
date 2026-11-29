const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const root = path.resolve(__dirname, '..');
const gameRoot = process.argv[2];
if (!gameRoot) throw Error('Usage: node .\\scripts\\run-loading-audio-inventory.js GAME_ROOT');
const output = path.join(root, 'artifacts/loading-audio/inventory-loading-audio.exe');
fs.mkdirSync(path.dirname(output), {recursive: true});
const compiler = 'C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe';
const s3pe = process.env.TS3_S3PE_DIR || 'C:/Program Files/s3pe';
for (const name of fs.readdirSync(s3pe).filter(name => /^s3pi\..*\.dll$/i.test(name)))
  fs.copyFileSync(path.join(s3pe, name), path.join(path.dirname(output), name));
const build = spawnSync(compiler, ['/nologo', '/target:exe', `/out:${output}`,
  `/reference:${path.join(s3pe, 's3pi.Interfaces.dll')}`,
  `/reference:${path.join(s3pe, 's3pi.Package.dll')}`,
  path.join(root, 'tools/inventory-loading-audio.cs')], {stdio: 'inherit', windowsHide: true});
if (build.status !== 0) process.exit(build.status || 1);
const packages = ['FullBuild0.package', 'FullBuild1.package', 'FullBuild2.package',
  'DeltaBuild0.package', 'DeltaBuild1.package', 'DeltaBuild2.package']
  .map(name => path.join(gameRoot, 'GameData/Shared/Packages', name));
const run = spawnSync(output, packages, {stdio: 'inherit', windowsHide: true});
if (run.status !== 0) process.exit(run.status || 1);
