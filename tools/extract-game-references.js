const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {loadConfig} = require('./network-client');
const {assertSupportedGameVersion} = require('./game-version-policy');

const root = path.resolve(__dirname, '..');
const compiler = 'C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe';
const s3pe = process.env.TS3_S3PE_DIR || 'C:/Program Files/s3pe';
const helperDirectory = path.join(root, 'artifacts/extraction-bin');
const helper = path.join(helperDirectory, 'extract-game-assemblies.exe');
const packages = [
  {name: 'simcore.package', sha256: 'cfec4dc8bf90a67a89437e3871bf20f1146330358a39b4a4f8e41f9b045d8575', directory: 'simcore',
    assemblies: [['28EE9D383A73463E', 'mscorlib'], ['342EE04373CF1E1C', 'System'], ['6AC101133051BEF1', 'System.Xml']]},
  {name: 'scripts.package', sha256: '0b6c3cd5ef22ad03df1f33065bcbd4e20bd7f4f29d0a96b6b868f5588b7d0c87', directory: 'scripts',
    assemblies: [['600F9EA1DDC99FB1', 'Sims3Metadata'], ['78CF6CF5304D0C4F', 'ScriptCore'], ['C356DF69B70ADD42', 'SimIFace']]},
  {name: 'gameplay.package', sha256: '9c68db66d62816128b5281ea5dd09e65bb2d0ae4e45db37bf024bb69cbf1d4f0', directory: 'gameplay',
    assemblies: [['03D6C8D903CE868C', 'Sims3GameplaySystems'], ['0CAE1C361E05B2B3', 'Sims3StoreObjects'],
      ['B9C90FDC6793BC0A', 'Sims3GameplayObjects'], ['F7C3ADE896D4E765', 'UI']]},
];
function run(command, args) {
  const result = spawnSync(command, args, {cwd: root, stdio: 'inherit'});
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(`${path.basename(command)} falhou (${result.status})`);
}
function hash(file) { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }
const executable = loadConfig().gameExecutable;
assertSupportedGameVersion(executable);
const gameBin = path.dirname(executable);
for (const file of [compiler, ...['s3pi.Interfaces.dll', 's3pi.Package.dll', 's3pi.ScriptResource.dll'].map(name => path.join(s3pe, name))])
  if (!fs.existsSync(file)) throw Error(`Dependencia ausente: ${file}`);
for (const item of packages) {
  const file = path.join(gameBin, item.name);
  if (!fs.existsSync(file) || hash(file) !== item.sha256) throw Error(`Package do jogo ausente ou de outra build: ${file}`);
}
fs.mkdirSync(helperDirectory, {recursive: true});
for (const name of ['s3pi.Interfaces.dll', 's3pi.Package.dll', 's3pi.ScriptResource.dll']) {
  const source = path.join(s3pe, name), target = path.join(helperDirectory, name);
  if (fs.existsSync(target) && hash(source) !== hash(target)) throw Error(`Copia s3pi existente difere: ${target}`);
  if (!fs.existsSync(target)) fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL);
}
run(compiler, ['/nologo', '/target:exe', '/platform:x86', '/out:' + helper,
  ...['s3pi.Interfaces.dll', 's3pi.Package.dll', 's3pi.ScriptResource.dll'].map(name => '/reference:' + path.join(s3pe, name)),
  path.join(root, 'tools/extract-game-assemblies.cs')]);
for (const item of packages) {
  const directory = path.join(root, 'artifacts', item.directory);
  run(helper, [path.join(gameBin, item.name), directory, ...item.assemblies.flat()]);
}
run(process.execPath, [path.join(root, 'tools/prepare-game-references.js')]);
console.log('Dez DLLs extraidas dos packages locais e referencias nominais conferidas. Nenhum arquivo do jogo foi modificado.');
