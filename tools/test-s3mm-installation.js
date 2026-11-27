const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const {install, remove, status} = require('./manage-s3mm-experiment');

const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ts3-s3mm-install-test-'));
const commit = 'd363c80ac1aa02396ce6628548e22088464ceecd';
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
let checks = 0;
function check(value, message) {assert.ok(value, message); checks++;}
function throws(action, expected) {assert.throws(action, expected); checks++;}
function write(file, text) {fs.mkdirSync(path.dirname(file), {recursive: true}); fs.writeFileSync(file, text);}
function fixture(name) {
  const root = path.join(temporaryRoot, name);
  const directory = path.join(root, 'artifacts/s3mm-experiment');
  const gameExecutable = path.join(root, 'game/bin/TS3W.exe');
  const binary = path.join(directory, 'release/Sims3MonoModder.asi');
  const observer = path.join(directory, 'build/TS3MP.S3MMRoutingObserver.dll');
  const helper = path.join(directory, 'build/S3MM.Helper.dll');
  write(gameExecutable, 'fixture game, never executed');
  write(binary, 'fixture S3MM binary'); write(observer, 'fixture observer'); write(helper, 'fixture helper');
  const entry = file => ({file: path.relative(root, file), sha256: hash(file)});
  write(path.join(directory, 'preparation.json'), JSON.stringify({commit, api: 3, binary: entry(binary)}));
  write(path.join(directory, 'build.json'), JSON.stringify({commit, api: 3, files: [observer, helper].map(entry)}));
  const s3mmDirectory = path.join(root, 'explicit-user-profile/S3MM');
  const options = {root, directory, config: {gameExecutable}, s3mmDirectory, assertGamesClosed: () => {}};
  return {root, directory, options, binary, observer, s3mmDirectory, receipt: path.join(directory, 'installation.json'),
    targets: [path.join(path.dirname(gameExecutable), 'Sims3MonoModder.asi'), path.join(s3mmDirectory, 'Mods/TS3MP.S3MMRoutingObserver.dll')]};
}
function snapshot(root) {
  const entries = [];
  function walk(current) {
    if (!fs.existsSync(current)) return;
    for (const item of fs.readdirSync(current, {withFileTypes: true}).sort((a, b) => a.name.localeCompare(b.name))) {
      const file = path.join(current, item.name);
      entries.push([path.relative(root, file), item.isDirectory() ? 'directory' : hash(file)]);
      if (item.isDirectory()) walk(file);
    }
  }
  walk(root); return JSON.stringify(entries);
}

try {
  const success = fixture('success');
  check(status(success.options).status === 'not-installed', 'initial status does not install');
  check(install(success.options).consistent, 'installation commits consistent receipt');
  check(success.targets.every((file, index) => hash(file) === hash(index === 0 ? success.binary : success.observer)), 'two payloads match manifests');
  check(!fs.existsSync(path.join(success.s3mmDirectory, 'Mods/S3MM.Helper.dll')), 'runtime helper not copied');
  const initialReceipt = fs.readFileSync(success.receipt, 'utf8');
  check(install(success.options).alreadyInstalled === true, 'consistent installation is idempotent');
  check(fs.readFileSync(success.receipt, 'utf8') === initialReceipt, 'idempotent install does not rewrite receipt');
  const preserved = [path.join(success.s3mmDirectory, 'logs/test.log'), path.join(success.s3mmDirectory, 'S3MM.toml'),
    path.join(success.s3mmDirectory, 'S3MM.Helper.dll'), path.join(success.s3mmDirectory, 'Mods/added-after-install.dll')];
  for (const file of preserved) write(file, 'preserved runtime or user file');
  const addedModBefore = snapshot(success.root);
  throws(() => install(success.options), /Outro mod\/script/);
  check(snapshot(success.root) === addedModBefore, 'repeat install refuses later user mod without modifying it');
  const removal = remove(success.options);
  check(removal.status === 'removed' && success.targets.every(file => !fs.existsSync(file)), 'removal removes only two owned payloads');
  check(preserved.every(file => fs.readFileSync(file, 'utf8') === 'preserved runtime or user file'), 'logs configuration helper and later user mod preserved');
  check(fs.existsSync(path.join(success.s3mmDirectory, 'Mods')), 'directories preserved');
  check(!fs.existsSync(success.receipt) && JSON.parse(fs.readFileSync(removal.history, 'utf8')).status === 'removed', 'removal archives ownership receipt');
  check(remove(success.options).status === 'not-installed', 'repeat removal does not touch history or other files');

  const explicit = fixture('explicit'); const explicitBefore = snapshot(explicit.root);
  throws(() => install({...explicit.options, s3mmDirectory: undefined}), /--s3mm-dir/);
  throws(() => install({...explicit.options, s3mmDirectory: path.join(explicit.root, 'wrong-folder')}), /--s3mm-dir/);
  check(snapshot(explicit.root) === explicitBefore, 'explicit path validation makes no mutations');

  const startup = fixture('startup'); const startupBefore = snapshot(startup.root);
  throws(() => install({...startup.options, assertGamesClosed: () => {throw Error('TS3W open fixture');}}), /TS3W open/);
  check(snapshot(startup.root) === startupBefore, 'startup guard refuses install before receipt and directory writes');

  for (const targetIndex of [0, 1]) {
    const existing = fixture(`preexisting-${targetIndex}`);
    write(existing.targets[targetIndex], targetIndex === 0 ? fs.readFileSync(existing.binary) : fs.readFileSync(existing.observer));
    const before = snapshot(existing.root);
    throws(() => install(existing.options), /preexistente|Outro mod/);
    check(snapshot(existing.root) === before, 'even identical preexisting file is not overwritten or claimed');
  }

  const badHash = fixture('hash'); write(badHash.binary, 'changed binary'); const hashBefore = snapshot(badHash.root);
  throws(() => install(badHash.options), /hash diferente/);
  check(snapshot(badHash.root) === hashBefore, 'source hash rejection makes no mutations');
  const badBuild = fixture('build-hash'); write(path.join(badBuild.directory, 'build/S3MM.Helper.dll'), 'changed helper');
  const buildBefore = snapshot(badBuild.root);
  throws(() => install(badBuild.options), /hash diferente/);
  check(snapshot(badBuild.root) === buildBefore, 'all build manifest inputs are checked');

  for (const subdirectory of ['Mods', 'Source', 'Scripts']) {
    const other = fixture(`other-${subdirectory}`); write(path.join(other.s3mmDirectory, subdirectory, 'nested/user-mod.cs'), 'preserve');
    const before = snapshot(other.root);
    throws(() => install(other.options), /Outro mod\/script/);
    check(snapshot(other.root) === before, 'preexisting scripts preserved and experiment refused');
  }

  const drift = fixture('drift'); install(drift.options); write(drift.targets[1], 'user changed installed observer');
  const driftBefore = snapshot(drift.root);
  throws(() => install(drift.options), /recibo/);
  throws(() => remove(drift.options), /hash diferente/);
  check(snapshot(drift.root) === driftBefore, 'destination drift refuses both install and removal before any deletion');

  const removeGuard = fixture('remove-guard'); install(removeGuard.options); const guardBefore = snapshot(removeGuard.root);
  throws(() => remove({...removeGuard.options, assertGamesClosed: () => {throw Error('TS3W open fixture');}}), /TS3W open/);
  check(snapshot(removeGuard.root) === guardBefore, 'startup guard refuses removal before rewriting receipt or deleting files');

  const rollback = fixture('rollback'); let copies = 0;
  throws(() => install({...rollback.options, copyFile(source, target, flags) {
    check(fs.existsSync(rollback.receipt), 'ownership plan exists before payload copy');
    if (++copies === 2) throw Error('fixture second copy failure');
    fs.copyFileSync(source, target, flags);
  }}), /fixture second copy failure/);
  check(rollback.targets.every(file => !fs.existsSync(file)) && !fs.existsSync(rollback.receipt), 'failed second copy rolls back first payload');
  check(fs.readdirSync(rollback.directory).some(name => name.endsWith('.rolled-back.json')), 'rollback preserves history');
  check(install(rollback.options).consistent, 'new installation allowed after complete rollback');
  remove(rollback.options);

  const incomplete = fixture('incomplete'); install(incomplete.options);
  const receipt = JSON.parse(fs.readFileSync(incomplete.receipt, 'utf8')); receipt.files[0].created = false;
  fs.writeFileSync(incomplete.receipt, JSON.stringify(receipt)); const incompleteBefore = snapshot(incomplete.root);
  throws(() => remove(incomplete.options), /propriedade/);
  check(snapshot(incomplete.root) === incompleteBefore, 'receipt cannot delete file without confirmed ownership');

  const missing = fixture('missing'); install(missing.options); fs.unlinkSync(missing.targets[0]);
  check(remove(missing.options).status === 'removed' && !fs.existsSync(missing.targets[1]), 'removal handles one already absent owned payload');

  const tampered = fixture('tampered'); install(tampered.options);
  const alteredReceipt = JSON.parse(fs.readFileSync(tampered.receipt, 'utf8')); alteredReceipt.files[0].target = path.join(tampered.root, 'unrelated.asi');
  fs.writeFileSync(tampered.receipt, JSON.stringify(alteredReceipt)); const tamperedBefore = snapshot(tampered.root);
  throws(() => remove(tampered.options), /destinos configurados/);
  check(snapshot(tampered.root) === tamperedBefore, 'receipt with altered destination is rejected without mutation');

  console.log(`S3MM installation fixtures: ${checks} verificacoes passaram; nenhum jogo instalado ou iniciado.`);
} finally {
  // Only remove this process's uniquely created fixture tree beneath os.tmpdir().
  const resolved = path.resolve(temporaryRoot);
  if (path.dirname(resolved) !== path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith('ts3-s3mm-install-test-')) throw Error('Diretorio temporario inesperado.');
  fs.rmSync(resolved, {recursive: true, force: true});
}
