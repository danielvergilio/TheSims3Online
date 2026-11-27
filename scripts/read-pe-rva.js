const fs = require('node:fs');

const file = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin/TS3W.exe';
const rva = Number.parseInt(process.argv[2], 16);
const length = Number.parseInt(process.argv[3] || '32', 10);
const data = fs.readFileSync(file);
const pe = data.readUInt32LE(0x3c);
const sections = data.readUInt16LE(pe + 6);
const optional = pe + 24;
const imageBase = data.readUInt32LE(optional + 28);
const sectionTable = optional + data.readUInt16LE(pe + 20);
let fileOffset = null;
for (let i = 0; i < sections; i += 1) {
  const offset = sectionTable + i * 40;
  const virtualSize = data.readUInt32LE(offset + 8);
  const virtualAddress = data.readUInt32LE(offset + 12);
  const rawSize = data.readUInt32LE(offset + 16);
  const rawPointer = data.readUInt32LE(offset + 20);
  if (rva >= virtualAddress && rva < virtualAddress + Math.max(virtualSize, rawSize)) {
    fileOffset = rawPointer + (rva - virtualAddress);
    break;
  }
}
if (fileOffset === null) throw new Error(`RVA nao mapeada: 0x${rva.toString(16)}`);
console.log(JSON.stringify({imageBase:`0x${imageBase.toString(16)}`,rva:`0x${rva.toString(16)}`,fileOffset:`0x${fileOffset.toString(16)}`,bytes:data.subarray(fileOffset,fileOffset+length).toString('hex')}));
