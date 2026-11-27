const fs = require('node:fs');
const file = process.argv[2];
const targets = process.argv.slice(3).map(x => Number(x));
const input = fs.readFileSync(file);
for (const target of targets) {
  const hits = [];
  for (let i = 0; i <= input.length - 5; i++) {
    if (input[i] !== 0xe8) continue;
    const rel = input.readInt32LE(i + 1);
    const va = 0x400000 + i + 5 + rel;
    if (va === target) hits.push({file_offset:'0x'+i.toString(16),va:'0x'+(0x400000+i).toString(16)});
  }
  console.log(JSON.stringify({target:'0x'+target.toString(16),hits}));
}
