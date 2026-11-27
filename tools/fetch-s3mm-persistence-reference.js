const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const commit = 'd363c80ac1aa02396ce6628548e22088464ceecd';
const files = ['src/modding/chain_compiler.cpp', 'src/modding/chain_compiler.h', 'src/modding/method_patcher.cpp', 'src/modding/persist_bridge.cpp', 'src/core/mono_types.h'];
const out = path.resolve(__dirname, '../artifacts/save-resume-investigation/hook-persistence');
fs.mkdirSync(out, {recursive: true});
(async () => {
  const rows = [];
  for (const source of files) {
    const url = `https://raw.githubusercontent.com/sims3fiend/Sims3MonoModder/${commit}/${source}`;
    const response = await fetch(url, {signal: AbortSignal.timeout(30000)});
    if (!response.ok) { rows.push({source, status: response.status}); continue; }
    const bytes = Buffer.from(await response.arrayBuffer());
    const file = path.join(out, path.basename(source));
    if (fs.existsSync(file) && !fs.readFileSync(file).equals(bytes)) throw Error('Existing file differs: ' + file);
    if (!fs.existsSync(file)) fs.writeFileSync(file, bytes, {flag: 'wx'});
    rows.push({source, url, file, sha256: crypto.createHash('sha256').update(bytes).digest('hex')});
  }
  fs.writeFileSync(path.join(out, 'source-manifest.json'), JSON.stringify({commit, rows}, null, 2) + '\n');
  console.log(JSON.stringify(rows));
})().catch(error => {console.error(error); process.exitCode = 1;});
