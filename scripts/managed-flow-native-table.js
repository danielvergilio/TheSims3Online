const fs = require('node:fs');
const crypto = require('node:crypto');
const input = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin/TS3W.exe';
const bytes = fs.readFileSync(input);
const pe = bytes.readUInt32LE(0x3c);
const opt = pe + 24;
const base = bytes.readUInt32LE(opt + 28);
const table = opt + bytes.readUInt16LE(pe + 20);
const sections = Array.from({length: bytes.readUInt16LE(pe + 6)}, (_, i) => {
  const offset = table + i * 40;
  return {name: bytes.subarray(offset, offset + 8).toString('ascii').replace(/\0/g, ''), rva: bytes.readUInt32LE(offset + 12), raw: bytes.readUInt32LE(offset + 20), size: bytes.readUInt32LE(offset + 16)};
});
function toVa(offset) {
  const section = sections.find(s => offset >= s.raw && offset < s.raw + s.size);
  return section ? base + section.rva + offset - section.raw : null;
}
console.log(JSON.stringify({input, sha256: crypto.createHash('sha256').update(bytes).digest('hex'), base: `0x${base.toString(16)}`}));
for (const name of ['ScriptCore.GameUtils::GameUtils_GetCommandLineSwitch', 'ScriptCore.GameUtils::GameUtils_RemoveStartupScreen', 'ScriptCore.GameUtils::GameUtils_TransitionToLoadWorldImpl']) {
  const offset = bytes.indexOf(Buffer.from(`${name}\0`, 'ascii'));
  if (offset < 0) continue;
  const va = toVa(offset);
  const pointer = Buffer.alloc(4);
  pointer.writeUInt32LE(va);
  for (let ref = bytes.indexOf(pointer); ref >= 0; ref = bytes.indexOf(pointer, ref + 1)) {
    const fn = ref >= 4 ? bytes.readUInt32LE(ref - 4) : 0;
    if (!sections.some(s => fn - base >= s.rva && fn - base < s.rva + s.size && s.name === '.text')) continue;
    console.log(JSON.stringify({name, stringVa: `0x${va.toString(16)}`, tableVa: `0x${toVa(ref - 4)?.toString(16)}`, functionVa: `0x${fn.toString(16)}`}));
  }
}
