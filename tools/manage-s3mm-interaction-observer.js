const fs = require('node:fs');
const path = require('node:path');
const {loadConfig} = require('./network-client');
const {assertGamesClosed} = require('./network-launcher');
const {directory, sha256} = require('./prepare-s3mm-experiment');

const root = path.resolve(__dirname, '..');
const buildDirectory = path.join(root, 'artifacts/s3mm-interaction-observer');
const receiptFile = path.join(buildDirectory, 'installation.json');
const observerName = 'TS3MP.S3MMInteractionObserver.dll';

function digest(file) { return sha256(fs.readFileSync(file)); }
function targets(s3mmDirectory) {
  const config = loadConfig();
  if (!path.isAbsolute(config.gameExecutable || '')) throw Error('gameExecutable absoluto requerido.');
  if (!path.isAbsolute(s3mmDirectory || '') || path.basename(s3mmDirectory).toLowerCase() !== 's3mm')
    throw Error('Informe --s3mm-dir CAMINHO_ABSOLUTO_S3MM.');
  return [path.join(path.dirname(config.gameExecutable), 'Sims3MonoModder.asi'),
    path.join(path.resolve(s3mmDirectory), 'Mods', observerName)];
}
function inputs() {
  const preparation = JSON.parse(fs.readFileSync(path.join(directory, 'preparation.json'), 'utf8'));
  const binary = path.resolve(root, preparation.binary.file);
  const buildFile = path.join(buildDirectory, 'build.json');
  let observer, observerSha256, observerCommit;
  if (fs.existsSync(buildFile)) {
    const build = JSON.parse(fs.readFileSync(buildFile, 'utf8'));
    observer = path.join(buildDirectory, observerName);
    const record = build.files.find(item => path.resolve(root, item.file) === observer);
    if (build.api !== 3 || !record) throw Error('Local S3MM observer build is incomplete.');
    observerSha256 = record.sha256;
    observerCommit = build.commit;
  } else {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'release/interaction-observer-manifest.json'), 'utf8'));
    observer = path.join(root, manifest.file);
    const sourceSha256 = sha256(fs.readFileSync(path.join(root, manifest.source), 'utf8').replace(/\r\n/g, '\n'));
    if (manifest.api !== 3 || sourceSha256 !== manifest.sourceSha256 ||
        fs.statSync(observer).size !== manifest.bytes) throw Error('Prebuilt S3MM observer manifest does not match source.');
    observerSha256 = manifest.sha256;
    observerCommit = manifest.upstreamCommit;
  }
  if (preparation.api !== 3 || observerCommit !== preparation.commit ||
      digest(binary) !== preparation.binary.sha256 || digest(observer) !== observerSha256)
    throw Error('S3MM binaries do not match the pinned manifests.');
  return [{source: binary, sha256: preparation.binary.sha256}, {source: observer, sha256: observerSha256}];
}
function status() {
  if (!fs.existsSync(receiptFile)) return {status: 'not-installed'};
  const receipt = JSON.parse(fs.readFileSync(receiptFile, 'utf8'));
  if (receipt.version !== 1 || !['installing', 'installed', 'removing', 'removed'].includes(receipt.status))
    throw Error('Recibo desconhecido; preservado.');
  const expected = targets(receipt.s3mmDirectory);
  if (!Array.isArray(receipt.files) || receipt.files.length !== 2 || receipt.files.some((file, index) =>
    file.target !== expected[index] || !/^[a-f0-9]{64}$/.test(file.sha256))) throw Error('Recibo inconsistente; preservado.');
  return {status: receipt.status, files: receipt.files.map(file => ({target: file.target,
    present: fs.existsSync(file.target), matches: fs.existsSync(file.target) && digest(file.target) === file.sha256}))};
}
function install(s3mmDirectory) {
  assertGamesClosed();
  fs.mkdirSync(buildDirectory, {recursive: true});
  if (fs.existsSync(receiptFile)) {
    const previous = status();
    if (previous.status !== 'removed' || previous.files.some(file => file.present))
      throw Error('Ja existe recibo deste observador; confira --status.');
    fs.renameSync(receiptFile, path.join(buildDirectory, `installation.${Date.now()}.removed.json`));
  }
  const planned = inputs().map((file, index) => ({...file, target: targets(s3mmDirectory)[index]}));
  const mods = path.dirname(planned[1].target);
  if (fs.existsSync(mods) && fs.readdirSync(mods).length) throw Error('S3MM/Mods nao esta vazia; preservada.');
  for (const item of planned) if (fs.existsSync(item.target)) throw Error('Arquivo ja existe; preservado: ' + item.target);
  const receipt = {version: 1, status: 'installing', s3mmDirectory: path.resolve(s3mmDirectory),
    files: planned.map(({target, sha256}) => ({target, sha256}))};
  fs.writeFileSync(receiptFile, JSON.stringify(receipt, null, 2) + '\n', {flag: 'wx'});
  try {
    for (const item of planned) {
      fs.mkdirSync(path.dirname(item.target), {recursive: true});
      fs.copyFileSync(item.source, item.target, fs.constants.COPYFILE_EXCL);
      if (digest(item.target) !== item.sha256) throw Error('Copia divergiu: ' + item.target);
    }
    receipt.status = 'installed';
    fs.writeFileSync(receiptFile, JSON.stringify(receipt, null, 2) + '\n');
    return status();
  } catch (error) {
    for (const item of planned) if (fs.existsSync(item.target) && digest(item.target) === item.sha256) fs.unlinkSync(item.target);
    receipt.status = 'removed';
    fs.writeFileSync(receiptFile, JSON.stringify(receipt, null, 2) + '\n');
    throw error;
  }
}
function remove() {
  assertGamesClosed();
  const state = status();
  if (state.status === 'not-installed' || state.status === 'removed') return state;
  if (state.files.some(file => file.present && !file.matches)) throw Error('Arquivo instalado alterado; preservado.');
  const receipt = JSON.parse(fs.readFileSync(receiptFile, 'utf8'));
  receipt.status = 'removing';
  fs.writeFileSync(receiptFile, JSON.stringify(receipt, null, 2) + '\n');
  for (const file of state.files) if (file.present) fs.unlinkSync(file.target);
  receipt.status = 'removed';
  fs.writeFileSync(receiptFile, JSON.stringify(receipt, null, 2) + '\n');
  return status();
}
function ensureInstalled(s3mmDirectory) {
  const state = status();
  const planned = inputs();
  if (state.status === 'installed' && state.files[1].target === targets(s3mmDirectory)[1] &&
      state.files.every((file, index) => file.matches && digest(file.target) === planned[index].sha256)) return state;
  if (state.status === 'installed') remove();
  else if (state.status !== 'not-installed' && state.status !== 'removed')
    throw Error('Instalacao S3MM incompleta; confira --status antes de iniciar.');
  return install(s3mmDirectory);
}
if (require.main === module) {
  try {
    const [action, marker, s3mmDirectory] = process.argv.slice(2);
    if (action === '--status' && !marker) console.log(JSON.stringify(status(), null, 2));
    else if (action === '--install' && marker === '--s3mm-dir' && s3mmDirectory) console.log(JSON.stringify(install(s3mmDirectory), null, 2));
    else if (action === '--remove' && !marker) console.log(JSON.stringify(remove(), null, 2));
    else throw Error('Uso: --status | --install --s3mm-dir CAMINHO | --remove');
  } catch (error) {console.error(error.message); process.exitCode = 1;}
}
module.exports = {status, install, remove, ensureInstalled};
