const fs = require('node:fs');
const file = process.argv[2];
const offset = Number(process.argv[3]);
const b = fs.readFileSync(file);
const pe = b.readUInt32LE(0x3c);
const sections = pe + 4 + 20;
const optionalSize = b.readUInt16LE(pe + 20);
const sectionTable = sections + optionalSize;
const count = b.readUInt16LE(pe + 6);
if (process.argv[4] === '--debug') console.error(JSON.stringify({pe: '0x' + pe.toString(16), count, optionalSize, sectionTable: '0x' + sectionTable.toString(16)}));
for (let i = 0; i < count; i++) {
  const s = sectionTable + i * 40;
  const name = b.subarray(s, s + 8).toString('ascii').replace(/\0+$/, '');
  const virtualSize = b.readUInt32LE(s + 8);
  const virtualAddress = b.readUInt32LE(s + 12);
  const rawSize = b.readUInt32LE(s + 16);
  const rawPointer = b.readUInt32LE(s + 20);
  if (offset >= rawPointer && offset < rawPointer + rawSize) {
    console.log(JSON.stringify({name, offset, rva: '0x' + (virtualAddress + offset - rawPointer).toString(16), va: '0x' + (0x400000 + virtualAddress + offset - rawPointer).toString(16)}));
  }
}
