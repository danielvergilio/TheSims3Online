const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const root = path.resolve(__dirname, '..');
const gameRoot = process.argv[2];
if (!gameRoot) throw Error('Usage: node .\\scripts\\run-loading-text-inventory.js GAME_ROOT');
const s3pe = process.env.TS3_S3PE_DIR || 'C:/Program Files/s3pe';
const directory = path.join(root, 'artifacts/loading-text');
const executable = path.join(directory, 'inventory-loading-text.exe');
fs.mkdirSync(directory, {recursive: true});
for (const name of fs.readdirSync(s3pe).filter(name => /^s3pi\..*\.dll$/i.test(name)))
  fs.copyFileSync(path.join(s3pe, name), path.join(directory, name));
const compiler = 'C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe';
const build = spawnSync(compiler, ['/nologo', '/target:exe', `/out:${executable}`,
  `/reference:${path.join(s3pe, 's3pi.Interfaces.dll')}`,
  `/reference:${path.join(s3pe, 's3pi.Package.dll')}`,
  path.join(root, 'tools/inventory-loading-text.cs')], {encoding: 'utf8', windowsHide: true});
if (build.error || build.status !== 0) throw Error(build.error?.message || build.stderr || build.stdout);
const packages = [
  ['UI', path.join(path.resolve(gameRoot), 'Game/Bin/UI/UI.package')],
  ['FullBuild0', path.join(path.resolve(gameRoot), 'GameData/Shared/Packages/FullBuild0.package')],
  ['DeltaBuild0', path.join(path.resolve(gameRoot), 'GameData/Shared/Packages/DeltaBuild0.package')],
];
let text = '';
for (const [name, file] of packages) {
  const result = spawnSync(executable, [s3pe, file, ...(name === 'UI' ? [] : ['--strings-only'])],
    {encoding: 'utf8', windowsHide: true, maxBuffer: 32 * 1024 * 1024});
  if (result.error || result.status !== 0) throw Error(`${name}: ${result.error?.message || result.stderr || result.stdout}`);
  text += `PACKAGE ${name}\n${result.stdout}`;
}
fs.writeFileSync(path.join(directory, 'inventory.txt'), text);
console.log(`Loading text inventory: ${path.join(directory, 'inventory.txt')} (${text.length} characters)`);
