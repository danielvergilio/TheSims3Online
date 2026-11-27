const fs = require('node:fs');
const path = 'C:/Program Files (x86)/Steam/steamapps/common/The Sims 3/Game/Bin/TS3W.exe';
const crypto = require('node:crypto');
const bytes = fs.readFileSync(path);
const hash = crypto.createHash('sha256').update(bytes).digest('hex');
if (hash !== '10b2423e2368e161774462b0ef1960231ad0af298d564a7bb6a6e78c5e880609') throw new Error('Executavel inesperado');
const matches = bytes.toString('latin1').match(/[\x20-\x7e]{5,200}/g) || [];
for (const value of matches) {
  if (/^ScriptCore\./.test(value) && /position|transform|selected|objectguid/i.test(value)) console.log(value);
}
