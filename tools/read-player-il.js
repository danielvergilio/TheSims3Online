const fs = require('node:fs');
const lines = fs.readFileSync('artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il', 'utf8').split('\n');
for (let i = 2; i < process.argv.length; i += 2) {
  const start = Number(process.argv[i]), count = Number(process.argv[i + 1]);
  process.stdout.write(lines.slice(start - 1, start - 1 + count).map((line, offset) => `${start + offset}: ${line}`).join('\n') + '\n');
}
