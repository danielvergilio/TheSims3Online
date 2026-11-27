const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const {createArtifactStore, sha256, wireHash} = require('./network-artifact-store');

const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'ts3-artifact-integrity-'));
const sim = String(0x5453335000000001n), revision = String(1n << 32n | 1n);
const key = `inventory/${sim}-${revision}.wire`, identity = {slot: 1, incarnation: 1};
const text = '7:TS3TEST1:1', bytes = Buffer.from(text);
let checks = 0;
const check = (actual, expected, message) => {assert.deepEqual(actual, expected, message); ++checks;};
function fixture(name) {const directory = path.join(temporary, name); fs.mkdirSync(directory); return directory;}
function writeRecord(directory, record, content) {
  const target = path.join(directory, ...record.key.split('/'));
  fs.mkdirSync(path.dirname(target), {recursive: true}); fs.writeFileSync(target, content);
  fs.writeFileSync(path.join(directory, '.index.jsonl'), JSON.stringify(record) + '\n');
}
try {
  const normal = fixture('normal'), store = createArtifactStore(normal);
  check(store.put(key, bytes, sha256(bytes), identity).created, true, 'initial commit');
  check(createArtifactStore(normal).read(key).bytes, bytes, 'valid persisted content restored');
  const index = path.join(normal, '.index.jsonl'), record = JSON.parse(fs.readFileSync(index, 'utf8'));
  fs.writeFileSync(index, JSON.stringify({...record, checksum: '123'}) + '\n');
  assert.throws(() => createArtifactStore(normal), /checksum/i, 'index checksum cannot override actual wire content'); ++checks;
  check(fs.readFileSync(path.join(normal, ...key.split('/'))), bytes, 'corrupt metadata never rewrites content');

  const invalidUtf8 = fixture('invalid-utf8'), malformed = Buffer.from([0xff, 0xfe, 0x3a]);
  writeRecord(invalidUtf8, {key, size: malformed.length, sha256: sha256(malformed), checksum: '1'}, malformed);
  assert.throws(() => createArtifactStore(invalidUtf8), /utf8/i, 'persisted UTF8 is validated after restart'); ++checks;
  const invalidWire = fixture('invalid-wire'), invalid = Buffer.from('50:short');
  writeRecord(invalidWire, {key, size: invalid.length, sha256: sha256(invalid), checksum: wireHash(invalid.toString())}, invalid);
  assert.throws(() => createArtifactStore(invalidWire), /wire-token/i, 'persisted wire token bounds are validated'); ++checks;
  const invalidPackage = fixture('package-checksum'), packageBytes = Buffer.from('native package');
  writeRecord(invalidPackage, {key: 'player-1-1.package', size: packageBytes.length, sha256: sha256(packageBytes), checksum: '1'}, packageBytes);
  assert.throws(() => createArtifactStore(invalidPackage), /checksum/i, 'binary packages cannot acquire an invented wire checksum'); ++checks;

  const orphan = fixture('orphan'), target = path.join(orphan, ...key.split('/'));
  fs.mkdirSync(path.dirname(target), {recursive: true}); fs.writeFileSync(target, bytes);
  const recovered = createArtifactStore(orphan);
  check(recovered.get(key), null, 'orphan remains unavailable before authenticated retry');
  check(recovered.put(key, bytes, sha256(bytes), identity).created, true, 'identical orphan is committed by valid retry');
  check(recovered.get(key).checksum, wireHash(text), 'orphan checksum derived from bytes');
  check(createArtifactStore(orphan).read(key).bytes, bytes, 'recovered orphan survives restart');
  check(fs.readFileSync(path.join(orphan, '.index.jsonl'), 'utf8').trim().split('\n').length, 1, 'recovery appends a single index record');
  check(recovered.put(key, bytes, sha256(bytes), identity).created, false, 'committed retry stays idempotent');

  const conflicting = fixture('orphan-conflict'), conflictTarget = path.join(conflicting, ...key.split('/'));
  fs.mkdirSync(path.dirname(conflictTarget), {recursive: true}); fs.writeFileSync(conflictTarget, Buffer.from('different orphan'));
  assert.throws(() => createArtifactStore(conflicting).put(key, bytes, sha256(bytes), identity), error => error.status === 409, 'different orphan is never overwritten'); ++checks;
  check(fs.readFileSync(conflictTarget, 'utf8'), 'different orphan', 'conflicting orphan preserved');
  check(fs.existsSync(path.join(conflicting, '.index.jsonl')), false, 'conflict does not commit metadata');
  const denied = fixture('orphan-owner'), deniedTarget = path.join(denied, 'player-2-1.package');
  fs.writeFileSync(deniedTarget, packageBytes);
  assert.throws(() => createArtifactStore(denied).put('player-2-1.package', packageBytes, sha256(packageBytes), identity), error => error.status === 403, 'orphan recovery cannot bypass ownership'); ++checks;
  check(fs.existsSync(path.join(denied, '.index.jsonl')), false, 'unauthorized orphan never indexed');

  const interrupted = fixture('interrupted-commit'), retry = createArtifactStore(interrupted), append = fs.appendFileSync;
  try {
    fs.appendFileSync = function(file, ...args) {
      if (file === path.join(interrupted, '.index.jsonl')) throw Object.assign(Error('injected commit failure'), {code: 'EIO'});
      return append.call(fs, file, ...args);
    };
    assert.throws(() => retry.put(key, bytes, sha256(bytes), identity), /injected commit failure/); ++checks;
  } finally {fs.appendFileSync = append;}
  check(retry.get(key), null, 'failed index append exposes no committed entry');
  check(retry.put(key, bytes, sha256(bytes), identity).created, true, 'retry repairs rename-before-index failure');
  check(createArtifactStore(interrupted).read(key).bytes, bytes, 'retry recovers durable index');
  console.log(`Artifact integrity: ${checks} checks passed; persisted checksum/UTF8/wire validation, orphan recovery, immutability and ownership.`);
} finally {
  const resolved = path.resolve(temporary), parent = path.resolve(os.tmpdir());
  if (path.dirname(resolved) !== parent || !path.basename(resolved).startsWith('ts3-artifact-integrity-')) throw Error('Unsafe fixture cleanup path.');
  fs.rmSync(resolved, {recursive: true, force: true});
}
