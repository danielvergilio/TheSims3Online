const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const input = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin/TS3W.exe';
const dumpbin = 'C:/Program Files (x86)/Microsoft Visual Studio/2022/BuildTools/VC/Tools/MSVC/14.44.35207/bin/Hostx64/x86/dumpbin.exe';
const [start, end] = process.argv.slice(2);
if (!/^0x[0-9a-f]+$/i.test(start || '') || !/^0x[0-9a-f]+$/i.test(end || '')) throw new Error('Expected hex start/end addresses');
const output = path.join(__dirname, `managed-flow-native-${start.slice(2)}-${end.slice(2)}.asm.txt`);
if (fs.existsSync(output)) throw new Error(`Refusing to overwrite ${output}`);
const result = spawnSync(dumpbin, ['/disasm:bytes', `/range:${start},${end}`, input], {encoding:'utf8', maxBuffer: 4 * 1024 * 1024, windowsHide:true});
if (result.status !== 0) throw new Error(result.stderr || result.stdout || `dumpbin exited ${result.status}`);
fs.writeFileSync(output, result.stdout, {encoding:'utf8', flag:'wx'});
if (process.argv[4] === 'summary') {
  console.log(result.stdout.split(/\r?\n/).filter(line => /\bcmp\s+.*,(?:0?3Ah|0?3Dh|0?2Dh|0?22h|0?20h|0?2Fh)|\bcall\s+|\bret\s/.test(line)).join('\n'));
} else {
  console.log(result.stdout);
}
console.log(`Saved ${output}`);
