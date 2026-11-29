const assert = require('node:assert/strict');
const fs = require('node:fs');
const {validatePlayerPackage} = require('./player-package-guard');

function fixture() {
  const bytes = Buffer.alloc(96 + 8 + 4 + 32);
  bytes.write('DBPF'); bytes.writeUInt32LE(2, 4);
  bytes.writeUInt32LE(1, 0x24);
  bytes.writeUInt32LE(36, 0x2c);
  bytes.writeUInt32LE(104, 0x40);
  bytes.writeUInt32LE(0xb4dd716b, 108);
  bytes.writeUInt32LE(1, 120);
  bytes.writeUInt32LE(96, 124);
  bytes.writeUInt32LE(8, 128);
  bytes.writeUInt32LE(8, 132);
  bytes.writeUInt32LE(0x0001ffff, 136);
  return bytes;
}

const bytes = fixture();
assert.equal(validatePlayerPackage(bytes).resources, 1);
for (const [label, mutation] of [
  ['non-DBPF', value => value.write('XXXX')],
  ['script resource', value => value.writeUInt32LE(0x073faa07, 108)],
  ['overlarge expansion', value => value.writeUInt32LE(10 * 1024 * 1024, 132)],
  ['index outside file', value => value.writeUInt32LE(999999, 0x40)],
  ['resource outside file', value => value.writeUInt32LE(999999, 124)],
  ['wrong compression bounds', value => value.writeUInt32LE(9, 132)],
]) {
  const modified = Buffer.from(bytes); mutation(modified);
  assert.throws(() => validatePlayerPackage(modified), /player-package-rejected/, label);
}
for (const file of process.argv.slice(2)) {
  const result = validatePlayerPackage(fs.readFileSync(file));
  console.log(`${file}: ${result.resources} resources, ${result.expandedBytes} expanded bytes`);
}
console.log('Player package structural guard: malformed, extra-code-type and oversized fixtures rejected.');
