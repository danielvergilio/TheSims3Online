// Read-only inspection of the exact Steam executable; never starts TS3.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const executable = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin/TS3W.exe';
const bytes = fs.readFileSync(executable);
if (crypto.createHash('sha256').update(bytes).digest('hex') !== '10b2423e2368e161774462b0ef1960231ad0af298d564a7bb6a6e78c5e880609') throw Error('Executable identity changed.');
const pe = bytes.readUInt32LE(0x3c), optional = pe + 24;
const imageBase = bytes.readUInt32LE(optional + 28), sectionStart = optional + bytes.readUInt16LE(pe + 20);
const sections = Array.from({length: bytes.readUInt16LE(pe + 6)}, (_, index) => {
  const offset = sectionStart + index * 40;
  return {rva: bytes.readUInt32LE(offset + 12), size: bytes.readUInt32LE(offset + 16), raw: bytes.readUInt32LE(offset + 20)};
});
function fileOffset(address) {
  const rva = address - imageBase, section = sections.find(value => rva >= value.rva && rva < value.rva + value.size);
  return section ? section.raw + rva - section.rva : null;
}
function literal(address) {
  const offset = fileOffset(address); if (offset === null) return '';
  for (const [encoding, step] of [['ascii', 1], ['utf16le', 2]]) {
    let end = offset;
    while (end < Math.min(bytes.length - step, offset + 512)) {
      const value = step === 1 ? bytes[end] : bytes.readUInt16LE(end);
      if (!value) break; if (value < 32 || value > 126) {end = offset; break;} end += step;
    }
    if (end > offset + 3 * step && (step === 1 ? bytes[end] === 0 : bytes.readUInt16LE(end) === 0)) return bytes.toString(encoding, offset, end);
  }
  return '';
}
if (process.argv[2] === '--products') {
  for (let address = 0x1152a38; address < 0x1152c00; address += 12) {
    const offset = fileOffset(address); if (offset === null) break;
    const id = bytes.readUInt32LE(offset); if (!id) break;
    console.log({address: address.toString(16), raw: [id, bytes.readUInt32LE(offset + 4), bytes.readUInt32LE(offset + 8)]});
  }
  const ascii = bytes.toString('latin1');
  for (const match of ascii.matchAll(/[\x20-\x7e]{6,160}/g)) {
    if (/^(Software\\|SOFTWARE\\)|EnabledPacks|DisabledPacks|SelectedPacks|ProductFlags|GameUtils.*Product|EPsEnabled|Steam.*Sims/.test(match[0])) console.log({offset: match.index.toString(16), text: match[0]});
  }
  process.exit(0);
}
if (process.argv[2] === '--bindings') {
  const text = 'ScriptCore.GameUtils::GameUtils_GetProductFlags';
  const offset = bytes.indexOf(Buffer.from(text));
  const section = sections.find(value => offset >= value.raw && offset < value.raw + value.size);
  const address = imageBase + section.rva + offset - section.raw;
  const needle = Buffer.alloc(4); needle.writeUInt32LE(address);
  for (let at = bytes.indexOf(needle); at !== -1; at = bytes.indexOf(needle, at + 1)) {
    const values = []; for (let delta = -8; delta <= 16; delta += 4) values.push('0x' + bytes.readUInt32LE(at + delta).toString(16));
    console.log({offset: at.toString(16), textAddress: address.toString(16), words: values});
  }
  process.exit(0);
}
if (process.argv[2] === '--callers') {
  const target = parseInt(process.argv[3], 16);
  if (!Number.isSafeInteger(target)) throw Error('Expected target address.');
  for (const section of sections) for (let offset = section.raw; offset < section.raw + section.size - 5; ++offset) {
    if (bytes[offset] !== 0xe8 && bytes[offset] !== 0xe9) continue;
    const address = imageBase + section.rva + offset - section.raw;
    if (address + 5 + bytes.readInt32LE(offset + 1) === target) console.log({candidate: address.toString(16), opcode: bytes[offset].toString(16)});
  }
  process.exit(0);
}
if (process.argv[2] === '--refs') {
  const target = parseInt(process.argv[3], 16), needle = Buffer.alloc(4); needle.writeUInt32LE(target);
  for (let offset = bytes.indexOf(needle); offset !== -1; offset = bytes.indexOf(needle, offset + 1)) {
    const section = sections.find(value => offset >= value.raw && offset < value.raw + value.size);
    console.log({candidate: (imageBase + section.rva + offset - section.raw).toString(16), literal: literal(target)});
  }
  process.exit(0);
}
const begin = process.argv[2] || '7d0d20', end = process.argv[3] || '7d10a0';
if (![begin, end].every(value => /^[a-f0-9]{6,8}$/i.test(value))) throw Error('Expected hexadecimal address bounds.');
const dumpbin = 'C:/Program Files (x86)/Microsoft Visual Studio/2022/BuildTools/VC/Tools/MSVC/14.44.35207/bin/Hostx64/x86/dumpbin.exe';
const result = spawnSync(dumpbin, ['/DISASM:BYTES', `/RANGE:0x${begin},0x${end}`, executable], {encoding: 'utf8'});
if (result.status !== 0 || result.error) throw result.error || Error(result.stdout + result.stderr);
const annotated = result.stdout.split(/\r?\n/).map(line => {
  const matches = [...line.matchAll(/\b([0-9A-F]{7,8})h\b/g)].map(match => literal(parseInt(match[1], 16))).filter(Boolean);
  return line + (matches.length ? '  ; ' + JSON.stringify(matches) : '');
}).join('\n');
const directory = path.join(root, 'artifacts/base-game'); fs.mkdirSync(directory, {recursive: true});
fs.writeFileSync(path.join(directory, `native-${begin}-${end}.txt`), annotated);
console.log(annotated);
