const fs = require('node:fs');
const root = JSON.parse(fs.readFileSync(process.argv[2] || 'evidencias-rea-gerenciado.json', 'utf8'));
function walk(value, path = []) {
  if (Array.isArray(value)) return value.forEach((v, i) => walk(v, path.concat(i)));
  if (!value || typeof value !== 'object') return;
  const text = JSON.stringify(value);
  if (text.includes('LoadSaveManager_CreateLoadSaveFileInfo_Impl') || text.includes('LoadSaveManager_LoadGame_Impl')) {
    console.log(JSON.stringify({path, keys:Object.keys(value), value}, null, 2));
  }
  for (const [k, v] of Object.entries(value)) walk(v, path.concat(k));
}
walk(root);
