const fs = require('node:fs');
const [file, start, count = '150'] = process.argv.slice(2);
const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
console.log(lines.slice(Number(start)-1, Number(start)-1+Number(count)).map((line,i)=>`${Number(start)+i}:${line}`).join('\n'));
