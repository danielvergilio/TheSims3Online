const fs = require('node:fs');
const file = process.argv[2];
for (const raw of process.argv.slice(3)) {
  const address = Number(raw);
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32LE(address >>> 0);
  const input = fs.readFileSync(file);
  const hits = [];
  for (let i = 0; i <= input.length - 4; i++) if (input.subarray(i, i + 4).equals(bytes)) hits.push('0x' + i.toString(16));
  console.log(JSON.stringify({address:raw,hits}));
}
