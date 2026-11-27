const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {directory, commit, sha256} = require('./prepare-s3mm-experiment');

const root = path.resolve(__dirname, '..');
const compiler = 'C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe';
const buildDirectory = path.join(directory, 'build');
const references = path.join(root, 'artifacts/references');

function compile(args) {
  const result = spawnSync(compiler, ['/nologo', '/noconfig', ...args], {stdio: 'inherit', cwd: root});
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(`Compilacao falhou (${result.status}).`);
}

function build() {
  const preparation = JSON.parse(fs.readFileSync(path.join(directory, 'preparation.json'), 'utf8'));
  if (preparation.api !== 3 || preparation.commit !== commit) throw Error('Execute prepare-s3mm-experiment.js para a API 3 fixada.');
  for (const item of preparation.files) {
    if (sha256(fs.readFileSync(path.join(root, item.file))) !== item.sha256) throw Error(`Fonte upstream foi alterada: ${item.file}`);
  }
  fs.mkdirSync(buildDirectory, {recursive: true});
  const helper = path.join(buildDirectory, 'S3MM.Helper.dll');
  const observer = path.join(buildDirectory, 'TS3MP.S3MMRoutingObserver.dll');
  const gameArgs = ['/target:library', '/platform:x86', '/unsafe', '/nostdlib+', '/reference:' + path.join(references, 'mscorlib.dll')];
  compile([...gameArgs, '/out:' + helper, path.join(directory, 'upstream/S3MM.cs')]);
  compile([...gameArgs, '/reference:' + helper,
    '/out:' + observer, path.join(root, 'probe/S3MMRoutingObserver.cs')]);
  const files = [helper, observer, path.join(references, 'mscorlib.dll'), path.join(root, 'probe/S3MMRoutingObserver.cs')]
    .map(file => ({file: path.relative(root, file), sha256: sha256(fs.readFileSync(file))}));
  fs.writeFileSync(path.join(directory, 'build.json'), JSON.stringify({commit, api: 3, compiler, files}, null, 2) + '\n');
  console.log('Observer API 3 compilado contra as DLLs EA extraidas; sem instalacao no jogo.');
}

if (require.main === module) {
  try {build();} catch (error) {console.error(error.message); process.exitCode = 1;}
}
module.exports = {build, compile, buildDirectory};
