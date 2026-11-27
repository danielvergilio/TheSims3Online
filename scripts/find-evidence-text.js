const fs = require('node:fs');
const wanted = /LoadSaveManager|UTFFoundation|EACommandLine|WorldFileMetadata/i;
function walk(value, out) {
  if (typeof value === 'string') { if (wanted.test(value)) out.push(value); return; }
  if (Array.isArray(value)) { for (const item of value) walk(item, out); return; }
  if (value && typeof value === 'object') for (const item of Object.values(value)) walk(item, out);
}
for (const file of fs.readdirSync('.').filter(name => /^evidencias-rea.*\.(json|js)$/i.test(name))) {
  const root = file.endsWith('.json') ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
  if (!root) continue;
  const out = []; walk(root, out);
  const unique = [...new Set(out)];
  if (unique.length) console.log(JSON.stringify({file, values: unique.slice(0, 100)}));
}
