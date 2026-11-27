const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const root = path.resolve(__dirname, '..');
const files = process.argv.slice(2);
if (!files.length) files.push('artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il', 'artifacts/cli-arguments/managed-Sims3GameplayObjects.il');
async function inspect(relative) {
  const output = [];
  const reader = readline.createInterface({input: fs.createReadStream(path.resolve(root, relative)), crlfDelay: Infinity});
  let line = 0, captured = false;
  for await (const text of reader) {
    ++line;
    if (/^\.class .*Sims3\.Gameplay\.Core\.RandomUtil$/.test(text)) captured = true;
    if (/\.class .*CallChat$/.test(text)) captured = true;
    if (captured) output.push(`${line}: ${text}`);
    if (/end of class Sims3\.Gameplay\.Core\.RandomUtil|end of class CallChat/.test(text)) captured = false;
  }
  const out = path.join(root, 'artifacts', `decision-evidence-${path.basename(relative)}`);
  fs.writeFileSync(out, output.join('\n') + '\n', 'utf8');
  console.log(JSON.stringify({source: relative, output: out, lines: output.length}));
}
Promise.all(files.map(inspect)).catch(error => {console.error(error); process.exitCode = 1;});
