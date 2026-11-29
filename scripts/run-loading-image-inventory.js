const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const root = path.resolve(__dirname, '..');
const gameRoot = process.argv[2];
if (!gameRoot) throw Error('Usage: node .\\scripts\\run-loading-image-inventory.js GAME_ROOT');
const s3pe = process.env.TS3_S3PE_DIR || 'C:/Program Files/s3pe';
const output = path.join(root, 'artifacts/loading-image-inventory');
const program = path.join(output, 'inventory-loading-images.exe');
fs.mkdirSync(output, {recursive: true});
for (const name of fs.readdirSync(s3pe).filter(name => /^s3pi\..*\.dll$/i.test(name)))
  fs.copyFileSync(path.join(s3pe, name), path.join(output, name));
const build = spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe', ['/nologo', '/target:exe', `/out:${program}`,
  `/reference:${path.join(s3pe, 's3pi.Interfaces.dll')}`,
  `/reference:${path.join(s3pe, 's3pi.Package.dll')}`,
  path.join(root, 'tools/inventory-loading-images.cs')], {encoding: 'utf8', windowsHide: true});
if (build.error || build.status !== 0) throw Error(build.error?.message || build.stderr || build.stdout);
const packages = [
  ['UI', path.join(path.resolve(gameRoot), 'Game/Bin/UI/UI.package')],
  ['DeltaBuild0', path.join(path.resolve(gameRoot), 'GameData/Shared/Packages/DeltaBuild0.package')],
  ['FullBuild0', path.join(path.resolve(gameRoot), 'GameData/Shared/Packages/FullBuild0.package')],
  ['FullBuild1', path.join(path.resolve(gameRoot), 'GameData/Shared/Packages/FullBuild1.package')],
];
let report = '';
for (const [name, file] of packages) {
  const result = spawnSync(program, [s3pe, file, path.join(output, name), ...(name.startsWith('FullBuild') ? ['--targeted'] : [])],
    {encoding: 'utf8', windowsHide: true, maxBuffer: 16 * 1024 * 1024});
  if (result.error || result.status !== 0) throw Error(`${name}: ${result.error?.message || result.stderr || result.stdout}`);
  report += `PACKAGE ${name}\n${result.stdout}`;
}
fs.writeFileSync(path.join(output, 'inventory.txt'), report);
console.log(`Image inventory: ${path.join(output, 'inventory.txt')} (${report.length} characters)`);
