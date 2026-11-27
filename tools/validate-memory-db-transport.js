const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const transport = path.join(root, 'artifacts/save-resume-investigation/memory-resource-db/transport');
const runtime = path.join(root, 'artifacts/save-resume-investigation/runtime');
const [exportId, importId] = process.argv.slice(2);
assert(/^\d+$/.test(exportId || '') && /^\d+$/.test(importId || '') && exportId !== importId,
  'Expected distinct numeric export and import run IDs');

const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const json = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const fileHash = file => sha256(fs.readFileSync(file));
function readRun(id, mode) {
  const dir = path.join(runtime, id);
  const logFile = path.join(dir, 'native-proof.log');
  const log = fs.readFileSync(logFile, 'utf8');
  const receipt = json(logFile + '.receipt.json');
  const save = json(path.join(dir, 'save-integrity.json'));
  const run = json(path.join(dir, 'run.json'));
  assert.equal(receipt.destination, logFile);
  assert.equal(receipt.sha256, fileHash(logFile));
  assert.equal(receipt.sourceRemoved, true);
  assert.equal(fs.existsSync(receipt.source), false);
  assert.equal(save.baselineUnchanged, true);
  assert.equal(save.copyUnchanged, true);
  assert.deepEqual(save.baselineBefore, save.baselineAfter);
  assert.deepEqual(save.copyBefore, save.copyAfter);
  assert(!/FAULT|FAILED|REFUSED|TIMEOUT/.test(log));
  assert(log.includes(`CONTEXT mode=${mode} pid=${run.pid} `));
  assert(log.includes('FRESH records=0 registeredGlobally=False directCanonicalKeys=True'));
  assert(log.includes('VERIFIED records=3 bytes=138 empty=1 canonicalKeysExact=True payloadsEqual=True wrappers=0 worldDBUnchanged=True globalManagerUnchanged=True'));
  assert(log.includes('CLEANUP close=True empty=True releaseRemaining=0 destroyedBeforePass=True'));
  assert(log.includes(`PASS ${mode} private resources ${mode === 'EXPORT' ? 'captured; source' : 'reconstructed from archived source payload; destination'} DB destroyed; no save call`));
  const records = [...log.matchAll(/^RESOURCE key=([0-9a-f]{32}) bytes=(\d+) hex=([0-9a-f]*)\r?$/gm)]
    .map(match => ({key: match[1], length: Number(match[2]), hex: match[3]}))
    .sort((a, b) => a.key.localeCompare(b.key));
  assert.equal(records.length, 3);
  assert.equal(new Set(records.map(record => record.key)).size, 3);
  assert(records.every(record => record.hex.length === record.length * 2));
  assert.equal(records.reduce((sum, record) => sum + record.length, 0), 138);
  assert.equal(records.filter(record => record.length === 0).length, 1);
  return {id, pid: run.pid, logSha256: receipt.sha256, records, log};
}

const source = readRun(exportId, 'EXPORT');
const destination = readRun(importId, 'IMPORT');
assert.notEqual(source.pid, destination.pid);
assert.deepEqual(destination.records, source.records);

const build = json(path.join(transport, 'import-build.json'));
assert.equal(build.mode, 'import');
assert.equal(build.input.sourceRun, exportId);
assert.equal(build.input.sourcePid, source.pid);
assert.equal(build.input.nativeLogSha256, source.logSha256);
assert.deepEqual(build.input.records, source.records);
assert.equal(build.input.payloadSha256, sha256(JSON.stringify(source.records)));
assert(destination.log.includes(`INPUT sourceRun=${exportId} sourcePid=${source.pid} payloadSha256=${build.input.payloadSha256}`));
for (const entry of build.files) assert.equal(fileHash(path.join(transport, entry.file)), entry.sha256);

const exportBuild = json(path.join(transport, 'export-build.json'));
for (const name of ['TS3MP.MemoryDbTransport.asi', 'TS3MP.MemoryDbTransport.dll']) {
  const expected = exportBuild.files.find(entry => entry.file === name);
  assert(expected);
  assert.equal(fileHash(path.join(runtime, exportId, 'export-' + name)), expected.sha256);
}
for (const kind of ['dbtransport', 'dbtransportasi']) {
  const receipt = json(path.join(transport, `installation-${kind}.json`));
  assert.equal(receipt.status, 'removed');
  assert.equal(fs.existsSync(receipt.target), false);
}

const result = {passed: true, scope: 'private-memory-db-resource-transport-only',
  exportRun: exportId, importRun: importId, exportPid: source.pid, importPid: destination.pid,
  recordCount: source.records.length, payloadBytes: 138, payloadSha256: build.input.payloadSha256,
  baselineUnchanged: true, disposableCopiesUnchanged: true, diagnosticsRemoved: true};
fs.writeFileSync(path.join(runtime, importId, 'transport-validation.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result));
