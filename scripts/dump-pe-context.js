const fs = require("node:fs");
const file = process.argv[2];
const offset = Number(process.argv[3]);
const length = Number(process.argv[4] || 512);
const data = fs.readFileSync(file).subarray(offset, offset + length);
for (let i = 0; i + 4 <= data.length; i += 4) {
  const value = data.readUInt32LE(i);
  if (value >= 0x400000 && value < 0x2000000) {
    console.log(JSON.stringify({ offset: `0x${(offset + i).toString(16)}`, value: `0x${value.toString(16)}` }));
  }
}
