const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const executable = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin/TS3W.exe';
const dumpbin = 'C:/Program Files (x86)/Microsoft Visual Studio/2022/BuildTools/VC/Tools/MSVC/14.44.35207/bin/Hostx64/x86/dumpbin.exe';
for (const [label, start, end] of [
  ['entry', '0xf7f371', '0xf7f471'],
  ['startup', '0xf7f0b1', '0xf7f1b1'],
  ['security-cookie', '0xf7f7c4', '0xf7f8c4'],
]) {
  const output = path.join(root, `artifacts/web-port/${label}.asm.txt`);
  const run = spawnSync(dumpbin, ['/disasm:bytes', `/range:${start},${end}`, executable], {
    encoding: 'utf8', windowsHide: true, maxBuffer: 2 * 1024 * 1024,
  });
  if (run.error || run.status !== 0) throw run.error || new Error(run.stderr || run.stdout);
  fs.writeFileSync(output, run.stdout);
  console.log(`${label}:`);
  console.log(run.stdout.split(/\r?\n/).filter(line => /^\s*00F7F[0-9A-F]{3}:/.test(line)).slice(0, 18).join('\n'));
  console.log(`Full disassembly: ${output}`);
}
