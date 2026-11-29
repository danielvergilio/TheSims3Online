const fs = require('node:fs');
const bytes = fs.readFileSync(process.argv[2]);
const start = process.argv[3] ? Number(process.argv[3]) : 0;
for (let offset = start; offset < Math.min(start + 128, bytes.length); offset += 16) {
  const ints = [0, 4, 8, 12].map(index => bytes.readUInt32LE(offset + index).toString(16).padStart(8, '0'));
  console.log(offset.toString(16).padStart(4, '0'), bytes.subarray(offset, offset + 16).toString('hex'), ints.join(' '));
}
