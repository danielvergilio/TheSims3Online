const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {readGameVersion} = require('./game-version-policy');

// Research-only extraction for editions that the multiplayer cannot yet launch.
const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
if (args.length !== 2 || args[0] !== '--exe')
  throw Error('Uso: node .\\tools\\extract-edition-assemblies.js --exe CAMINHO_PARA_EXE');
const executable = path.resolve(args[1]);
const gameBin = path.dirname(executable);
const compiler = 'C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe';
const s3pe = process.env.TS3_S3PE_DIR || 'C:/Program Files/s3pe';
const helperDirectory = path.join(root, 'artifacts/extraction-bin');
const helper = path.join(helperDirectory, 'extract-game-assemblies.exe');
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const packages = ['simcore.package', 'scripts.package', 'gameplay.package'];
function run(command, commandArgs) {
  const result = spawnSync(command, commandArgs, {cwd: root, stdio: 'inherit'});
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(`${path.basename(command)} falhou (${result.status})`);
}
for (const file of [executable, compiler, ...packages.map(name => path.join(gameBin, name)),
  ...['s3pi.Interfaces.dll', 's3pi.Package.dll', 's3pi.ScriptResource.dll'].map(name => path.join(s3pe, name))])
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw Error(`Arquivo ausente: ${file}`);
const executableHash = hash(executable);
const outputDirectory = path.join(root, 'artifacts/editions', executableHash);
fs.mkdirSync(helperDirectory, {recursive: true});
for (const name of ['s3pi.Interfaces.dll', 's3pi.Package.dll', 's3pi.ScriptResource.dll']) {
  const source = path.join(s3pe, name), target = path.join(helperDirectory, name);
  if (fs.existsSync(target) && hash(source) !== hash(target)) throw Error(`Copia s3pi existente difere: ${target}`);
  if (!fs.existsSync(target)) fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL);
}
run(compiler, ['/nologo', '/target:exe', '/platform:x86', '/out:' + helper,
  ...['s3pi.Interfaces.dll', 's3pi.Package.dll', 's3pi.ScriptResource.dll'].map(name => '/reference:' + path.join(s3pe, name)),
  path.join(root, 'tools/extract-game-assemblies.cs')]);
for (const name of packages) {
  const target = path.join(outputDirectory, path.basename(name, '.package'));
  run(helper, [path.join(gameBin, name), target, '--all']);
}
const report = {executable: path.basename(executable), executableSha256: executableHash,
  version: readGameVersion(executable),
  packages: packages.map(name => ({name, sha256: hash(path.join(gameBin, name))})),
  note: 'Somente pesquisa: estas DLLs nao foram instaladas em artifacts/references nem aprovadas pelo launcher.'};
const reportPath = path.join(outputDirectory, 'inventory.json');
if (fs.existsSync(reportPath) && fs.readFileSync(reportPath, 'utf8') !== JSON.stringify(report, null, 2) + '\n')
  throw Error(`Inventario existente difere: ${reportPath}`);
if (!fs.existsSync(reportPath)) fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', {flag: 'wx'});
console.log(`DLLs da edicao extraidas apenas para pesquisa: ${outputDirectory}`);
