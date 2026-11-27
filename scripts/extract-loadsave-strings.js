const fs = require('node:fs');

const file = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin/TS3W.exe';
const bytes = fs.readFileSync(file);
const result = [];

function add(encoding, start, end) {
  const value = bytes.subarray(start, end).toString(encoding);
  if (/load|save|world|commandline|continue|resume|startup|autostart/i.test(value)) {
    result.push({ encoding, offset: start, value });
  }
}

for (let i = 12_480_000; i < Math.min(bytes.length, 12_650_000); i += 1) {
  if (i > 0 && bytes[i - 1] >= 0x20 && bytes[i - 1] <= 0x7e) continue;
  if (i > 1 && bytes[i - 2] >= 0x20 && bytes[i - 2] <= 0x7e && bytes[i - 1] === 0) continue;
  let end = i;
  while (end < bytes.length && bytes[end] >= 0x20 && bytes[end] <= 0x7e) end += 1;
  if (end - i >= 5) add('latin1', i, end);
  end = i;
  while (end + 1 < bytes.length && bytes[end] >= 0x20 && bytes[end] <= 0x7e && bytes[end + 1] === 0) end += 2;
  if (end - i >= 10) add('utf16le', i, end);
}

const unique = new Map(result.map(item => [`${item.encoding}:${item.offset}`, item]));
for (const item of unique.values()) console.log(JSON.stringify(item));
