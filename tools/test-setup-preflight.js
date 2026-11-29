const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const {preflight} = require('./setup-preflight');

const source = path.resolve(__dirname, '..');
const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'ts3mp-setup-preflight-'));
const bin = path.join(fixture, 'Game/Bin');
const game = path.join(bin, 'TS3W.exe');
const documents = path.join(fixture, 'Documents');
const mods = path.join(documents, 'Electronic Arts/The Sims 3/S3MM/Mods');
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const write = (file, bytes) => {fs.mkdirSync(path.dirname(file), {recursive: true}); fs.writeFileSync(file, bytes);};
const gameFiles = ['TS3W.exe', 'simcore.package', 'scripts.package', 'gameplay.package'];
const expectedGameHashes = Object.fromEntries(gameFiles.map(name => [name, hash(name)]));
const check = () => preflight(game, {documents}, {base: fixture, expectedGameHashes, checkVersion: () => {}});

try {
  for (const name of ['native-manifest.json', 'interaction-observer-manifest.json']) {
    const target = path.join(fixture, 'release', name);
    fs.mkdirSync(path.dirname(target), {recursive: true});
    fs.copyFileSync(path.join(source, 'release', name), target);
  }
  for (const name of gameFiles) write(path.join(bin, name), name);
  assert.equal(check().documents, documents);
  const bridge = path.join(bin, 'TS3RingBridge.asi');
  fs.copyFileSync(path.join(source, 'release/TS3RingBridge.asi'), bridge);
  check();
  write(bridge, 'unknown bridge');
  assert.throws(check, /Bridge.*preserved/);
  fs.unlinkSync(bridge);
  write(path.join(bin, 'wininet.dll'), 'unknown loader');
  assert.throws(check, /ASI loader.*preserved/);
  fs.unlinkSync(path.join(bin, 'wininet.dll'));
  write(path.join(mods, 'other.dll'), 'other S3MM mod');
  assert.throws(check, /Existing S3MM files/);
  fs.unlinkSync(path.join(mods, 'other.dll'));
  const observer = JSON.parse(fs.readFileSync(path.join(fixture, 'release/interaction-observer-manifest.json'), 'utf8'));
  const receipt = path.join(fixture, 'artifacts/s3mm-interaction-observer/installation.json');
  const s3mm = path.join(bin, 'Sims3MonoModder.asi');
  const observerTarget = path.join(mods, 'TS3MP.S3MMInteractionObserver.dll');
  write(receipt, JSON.stringify({version: 1, status: 'removed', files: [
    {target: s3mm, sha256: require('./prepare-s3mm-experiment').releaseSha256},
    {target: observerTarget, sha256: observer.sha256},
  ]}));
  check();
  write(s3mm, 'unowned S3MM');
  assert.throws(check, /Removed S3MM installation still has files/);
  fs.unlinkSync(s3mm);
  write(path.join(bin, 'gameplay.package'), 'other game build');
  assert.throws(check, /Game gameplay\.package.*preserved/);
  console.log('Setup preflight: tested game hashes and existing-file conflicts in a disposable fixture.');
} finally {
  const resolved = path.resolve(fixture);
  if (path.dirname(resolved) !== path.resolve(os.tmpdir()) ||
      !path.basename(resolved).startsWith('ts3mp-setup-preflight-'))
    throw Error('Unexpected fixture directory.');
  fs.rmSync(resolved, {recursive: true, force: true});
}
