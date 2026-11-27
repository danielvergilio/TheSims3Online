const {spawnSync} = require('node:child_process');
const fs = require('node:fs');

const ildasm = process.env.TS3_INVENTORY_ILDASM || 'ildasm.exe';
const input = process.argv[2] || 'artifacts/references/SimIFace.dll';
const output = process.argv[3] || 'artifacts/loadsave-inspect.il';
const result = spawnSync(ildasm, ['/text', input, `/out=${output}`], {encoding: 'utf8'});
if (result.status !== 0) throw new Error(result.stderr || result.stdout || `ildasm exited ${result.status}`);
const lines = fs.readFileSync(output, 'utf8').split(/\r?\n/);
let active = false;
for (const line of lines) {
  if (/\.class .*LoadSave(FileInfo|Manager)/.test(line)) active = true;
  if (active) console.log(line);
  if (active && /^\s*}\s*\/\/ end of class/.test(line)) active = false;
}
