// Focused static evidence: no game/native service is loaded or executed.
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const root = path.resolve(__dirname, '..');
const input = readline.createInterface({input: fs.createReadStream(path.join(root, 'artifacts/autoload-managed/managed-flow-Sims3GameplaySystems-all.il')), crlfDelay: Infinity});
let line = 0, active = null;
const evidence = [], instructions = [];
(async () => {
  for await (const text of input) {
    ++line;
    for (const name of ['ChoosePostureIdle', 'ChooseIdleFromType'])
      if (text.trimStart().startsWith(name + '(')) active = name;
    if (!active) continue;
    evidence.push(`${line}: ${text}`);
    if (/\b(call|callvirt|newobj|stfld|stsfld)\s/.test(text)) instructions.push(`${line}: ${text.trim()}`);
    if (text.includes('// end of method IdleManager::' + active)) active = null;
  }
  fs.writeFileSync(path.join(root, 'artifacts/decision-idle-evidence.il'), evidence.join('\n') + '\n', 'utf8');
  console.log(instructions.join('\n'));
})().catch(error => {console.error(error); process.exitCode = 1;});
