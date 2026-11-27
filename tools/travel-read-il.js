const fs = require('node:fs');
const path = require('node:path');
const file = process.argv[2] || 'artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il';
const start = Number(process.argv[3]);
const count = Number(process.argv[4]);
if (!Number.isInteger(start) || !Number.isInteger(count) || start < 1 || count < 1 || count > 2000) throw Error('Use file start count');
const lines = fs.readFileSync(path.resolve(file), 'utf8').split(/\r?\n/);
for (let i = start - 1; i < Math.min(lines.length, start - 1 + count); i++) process.stdout.write(`${i + 1}: ${lines[i]}\n`);
