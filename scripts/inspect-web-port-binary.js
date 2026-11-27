const fs = require('node:fs');
const crypto = require('node:crypto');

const file = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin/TS3W.exe';
const bytes = fs.readFileSync(file);
const pe = bytes.readUInt32LE(0x3c);
if (bytes.toString('ascii', 0, 2) !== 'MZ' || bytes.toString('ascii', pe, pe + 4) !== 'PE\0\0') {
  throw new Error('Not a PE executable');
}
const optional = pe + 24;
const entryRva = bytes.readUInt32LE(optional + 16);
const imageBase = bytes.readUInt32LE(optional + 28);
const sectionStart = optional + bytes.readUInt16LE(pe + 20);
const sections = Array.from({ length: bytes.readUInt16LE(pe + 6) }, (_, i) => {
  const p = sectionStart + 40 * i;
  return {
    name: bytes.subarray(p, p + 8).toString('ascii').replace(/\0/g, ''),
    rva: `0x${bytes.readUInt32LE(p + 12).toString(16)}`,
    virtualSize: bytes.readUInt32LE(p + 8),
    rawSize: bytes.readUInt32LE(p + 16),
  };
});
console.log(JSON.stringify({ file, sha256: crypto.createHash('sha256').update(bytes).digest('hex'), imageBase: `0x${imageBase.toString(16)}`, entryRva: `0x${entryRva.toString(16)}`, entryVa: `0x${(imageBase + entryRva).toString(16)}`, sections }, null, 2));
