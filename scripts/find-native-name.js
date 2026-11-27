const fs = require("node:fs");

const file = process.argv[2];
const needle = Buffer.from(process.argv[3], "utf8");
const data = fs.readFileSync(file);
let offset = data.indexOf(needle);
while (offset >= 0) {
  const start = Math.max(0, offset - 64);
  const end = Math.min(data.length, offset + needle.length + 128);
  console.log(JSON.stringify({ offset: `0x${offset.toString(16)}`, context: data.subarray(start, end).toString("hex") }));
  offset = data.indexOf(needle, offset + 1);
}
