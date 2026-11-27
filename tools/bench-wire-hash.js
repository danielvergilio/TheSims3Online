const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {performance} = require('node:perf_hooks');
const {wireHash} = require('./network-artifact-store');

// Reference is the previous production UTF-16 algorithm, also used by C#.
function reference(text) {
  let hash = 14695981039346656037n;
  for (let index = 0; index < text.length; ++index)
    hash = BigInt.asUintN(64, (hash ^ BigInt(text.charCodeAt(index))) * 1099511628211n);
  return hash.toString();
}
let checks = 0, seed = 0x13579bdf;
function equal(text) {assert.equal(wireHash(text), reference(text)); ++checks;}
for (const value of ['', 'a', 'hello', '\0', '\uffff', '\ud800', '\udfff', '😀', 'a\ud800b\udfff', '\ufeffação:漢字🎣\r\n']) equal(value);
for (let sample = 0; sample < 2000; ++sample) {
  let value = '';
  for (let index = 0; index < sample % 257; ++index) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    value += String.fromCharCode(seed >>> 16);
  }
  equal(value);
}
equal(Array.from({length: 65536}, (_, code) => String.fromCharCode(code)).join(''));
const captures = [];
function walk(directory, actionGraphsOnly = false) {
  if (!fs.existsSync(directory) || captures.length >= 20) return;
  for (const entry of fs.readdirSync(directory, {withFileTypes: true}).sort((a,b) => a.name.localeCompare(b.name))) {
    if (captures.length >= 20) return;
    if (entry.isSymbolicLink()) continue;
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(file, actionGraphsOnly);
    else if (entry.isFile() && file.endsWith('.wire') && entry.name !== 'client-bootstrap.wire' && (!actionGraphsOnly || /^\d+-\d+\.wire$/.test(entry.name))) {
      const text = fs.readFileSync(file, 'utf8'); equal(text); captures.push(text);
    }
  }
}
walk(path.resolve(__dirname, '../artifacts/network-server/6f3541de-7e1e-4459-bf94-2fa358797073/artifacts/actions'), true);
const recordedActionGraphs = captures.length;
walk(path.resolve(__dirname, '../artifacts/network-clients'));
const values = [
  {name: 'ASCII-2Mi-code-units', text: 'TS3INV1:logical-inventory:1234567890;'.repeat(70000).slice(0, 2 * 1024 * 1024)},
  {name: 'UTF16-2Mi-code-units', text: 'ação漢字😀\ud800;'.repeat(240000).slice(0, 2 * 1024 * 1024)},
];
for (const item of values) equal(item.text);
function timed(fn, text, repetitions) {
  const times = []; let checksum;
  for (let run = 0; run < repetitions; ++run) {
    const start = performance.now(); checksum = fn(text); times.push(performance.now() - start);
  }
  times.sort((a,b) => a - b); return {ms: times[Math.floor(times.length / 2)], checksum};
}
for (const text of captures.slice(0, 3)) {wireHash(text); reference(text);}
const measurements = values.map(({name, text}) => {
  wireHash(text); reference(text);
  const before = timed(reference, text, 5), after = timed(wireHash, text, 5);
  assert.equal(before.checksum, after.checksum);
  return {name, codeUnits: text.length, previousMedianMs: +before.ms.toFixed(3), currentMedianMs: +after.ms.toFixed(3), speedup: +(before.ms / after.ms).toFixed(2)};
});
const receipt = {gameLaunched: false, checks, recordedWireFiles: captures.length, recordedActionGraphs, measurements};
const target = path.resolve(__dirname, '../artifacts/performance-wire-hash.json');
fs.writeFileSync(target, JSON.stringify(receipt, null, 2) + '\n');
console.log(JSON.stringify(receipt));
