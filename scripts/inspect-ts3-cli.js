const fs = require('node:fs');

const file = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin/TS3W.exe';
const bytes = fs.readFileSync(file);

function collectAscii() {
  const out = [];
  let start = -1;
  for (let i = 0; i <= bytes.length; i += 1) {
    const printable = i < bytes.length && bytes[i] >= 0x20 && bytes[i] <= 0x7e;
    if (printable && start < 0) start = i;
    if ((!printable || i === bytes.length) && start >= 0) {
      if (i - start >= 5) out.push({encoding: 'ascii', offset: start, value: bytes.subarray(start, i).toString('latin1')});
      start = -1;
    }
  }
  return out;
}

function collectUtf16() {
  const out = [];
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    let end = i;
    while (end + 1 < bytes.length && bytes[end] >= 0x20 && bytes[end] <= 0x7e && bytes[end + 1] === 0) end += 2;
    if (end - i >= 10) out.push({encoding: 'utf16le', offset: i, value: bytes.subarray(i, end).toString('utf16le')});
  }
  return out;
}

const terms = /command|loadsave|savegame|worldfile|continue|resume|startup|autostart|launch|argument/i;
const records = [...collectAscii(), ...collectUtf16()].filter(x => terms.test(x.value));
const unique = new Map(records.map(x => [`${x.encoding}:${x.offset}`, x]));
for (const item of [...unique.values()].sort((a, b) => a.offset - b.offset)) console.log(JSON.stringify(item));
