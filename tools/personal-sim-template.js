const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {validatePlayerPackage} = require('./player-package-guard');

const STAGED_NAME = 'TS3MP_personal_template.package';
const REJECTED_NAME = 'TS3MP-template-rejected.flag';

function paths(identityDocuments, storageRoot = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), '.local', 'share'), 'TS3Multiplayer', 'saved-sims')) {
  const id = crypto.createHash('sha256').update(path.resolve(identityDocuments).toLowerCase()).digest('hex');
  const directory = path.resolve(storageRoot);
  return {directory, packageFile: path.join(directory, `${id}.package`), sealFile: path.join(directory, `${id}.json`), keyFile: path.join(directory, `${id}.key`)};
}

function checkedFile(file) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 2 * 1024 * 1024) throw Error('personal-sim-invalid-file');
  return fs.readFileSync(file);
}

function seal(key, bytes) {return crypto.createHmac('sha256', key).update(bytes).digest('hex');}

function discard(record) {
  for (const file of [record.packageFile, record.sealFile, record.keyFile]) {
    try {
      if (path.dirname(file) !== record.directory) throw Error('personal-sim-invalid-path');
      unhide(file);
      fs.unlinkSync(file);
    } catch (error) {if (error.code !== 'ENOENT') throw error;}
  }
}

function hide(file) {
  if (process.platform === 'win32') execFileSync('attrib.exe', ['+h', file], {windowsHide: true, stdio: 'ignore'});
}

function unhide(file) {
  if (process.platform === 'win32' && fs.existsSync(file)) execFileSync('attrib.exe', ['-h', file], {windowsHide: true, stdio: 'ignore'});
}

function read(identityDocuments, storageRoot) {
  const record = paths(identityDocuments, storageRoot);
  if (!fs.existsSync(record.packageFile)) return null;
  try {
    const bytes = checkedFile(record.packageFile);
    validatePlayerPackage(bytes);
    const key = checkedFile(record.keyFile);
    if (key.length !== 32) throw Error('personal-sim-invalid-key');
    const metadata = JSON.parse(checkedFile(record.sealFile).toString('utf8'));
    const expected = seal(key, bytes);
    if (metadata.version !== 1 || !/^[a-f0-9]{64}$/.test(metadata.hmac || '') ||
        !crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(metadata.hmac, 'hex')))
      throw Error('personal-sim-seal-mismatch');
    return bytes;
  } catch (error) {
    discard(record);
    console.warn(`Modelo pessoal do Sim descartado: ${error.message}`);
    return null;
  }
}

function store(identityDocuments, bytes, storageRoot) {
  validatePlayerPackage(bytes);
  const record = paths(identityDocuments, storageRoot);
  fs.mkdirSync(record.directory, {recursive: true, mode: 0o700});
  let key;
  if (fs.existsSync(record.keyFile)) key = checkedFile(record.keyFile);
  else {
    key = crypto.randomBytes(32);
    fs.writeFileSync(record.keyFile, key, {flag: 'wx', mode: 0o600});
  }
  if (key.length !== 32) throw Error('personal-sim-invalid-key');
  const packageTemp = `${record.packageFile}.new-${crypto.randomUUID()}`;
  const sealTemp = `${record.sealFile}.new-${crypto.randomUUID()}`;
  try {
    fs.writeFileSync(packageTemp, bytes, {flag: 'wx', mode: 0o600});
    fs.writeFileSync(sealTemp, JSON.stringify({version: 1, hmac: seal(key, bytes)}) + '\n', {flag: 'wx', mode: 0o600});
    unhide(record.packageFile);
    unhide(record.sealFile);
    fs.renameSync(packageTemp, record.packageFile);
    fs.renameSync(sealTemp, record.sealFile);
    for (const file of [record.directory, record.keyFile, record.packageFile, record.sealFile]) hide(file);
  } finally {
    for (const file of [packageTemp, sealTemp]) if (fs.existsSync(file)) fs.unlinkSync(file);
  }
  return record;
}

function stage(client, gameDirectory, storageRoot) {
  if (client.identity.restoring) return false;
  const bytes = read(client.identityDocuments || client.documents, storageRoot);
  if (!bytes) return false;
  fs.writeFileSync(path.join(gameDirectory, 'Library', STAGED_NAME), bytes, {flag: 'wx'});
  return true;
}

function prepareStartup(client, gameDirectory, {recoverPersonalSim = true, openCasWhenNoSavedSim = true, storageRoot} = {}) {
  if (client.identity.restoring) return {openCas: false, staged: false};
  const identity = client.identityDocuments || client.documents;
  const hadPackage = recoverPersonalSim && fs.existsSync(paths(identity, storageRoot).packageFile);
  const staged = recoverPersonalSim && stage(client, gameDirectory, storageRoot);
  return {openCas: openCasWhenNoSavedSim && !hadPackage, staged};
}

function watch(client, gameDirectory, storageRoot, {capture = true} = {}) {
  if (client.identity.restoring) return () => {};
  const source = path.join(client.sessionDirectory, `player-${client.identity.slot}-${client.identity.incarnation}.package`);
  const rejected = path.join(gameDirectory, REJECTED_NAME);
  let finished = false, rejectionHandled = false;
  function poll() {
    if (finished) return;
    if (!rejectionHandled && fs.existsSync(rejected)) {
      discard(paths(client.identityDocuments || client.documents, storageRoot));
      const staged = path.join(gameDirectory, 'Library', STAGED_NAME);
      if (fs.existsSync(staged)) {
        const info = fs.lstatSync(staged);
        if (!info.isFile() || info.isSymbolicLink()) throw Error('personal-sim-invalid-staged-file');
        fs.unlinkSync(staged);
      }
      rejectionHandled = true;
      console.warn('Modelo pessoal do Sim rejeitado pelo jogo; um Sim aleatorio sera criado.');
    } else if (capture && fs.existsSync(source)) {
      try {
        store(client.identityDocuments || client.documents, checkedFile(source), storageRoot);
        console.log('Sim criado no CAS salvo como modelo pessoal.');
      } catch (error) {console.warn(`Modelo pessoal do Sim nao salvo: ${error.message}`);}
      finished = true;
    }
  }
  function guardedPoll() {
    try {poll();} catch (error) {console.warn(`Modelo pessoal do Sim: ${error.message}`);}
  }
  const timer = setInterval(guardedPoll, 1000);
  guardedPoll();
  return () => {guardedPoll(); clearInterval(timer);};
}

module.exports = {STAGED_NAME, REJECTED_NAME, paths, read, store, discard, stage, prepareStartup, watch};
