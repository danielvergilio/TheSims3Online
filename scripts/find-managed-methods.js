const fs = require('node:fs');
function walk(value) {
  if (Array.isArray(value)) { for (const item of value) walk(item); return; }
  if (!value || typeof value !== 'object') return;
  if ((value.name === 'LoadGame' || value.name === 'CreateLoadSaveFileInfo' || value.name === 'GetCurrentSaveGameInfo') && value.method_list === undefined) console.log(JSON.stringify(value));
  for (const item of Object.values(value)) walk(item);
}
walk(JSON.parse(fs.readFileSync('evidencias-rea-gerenciado.json', 'utf8')));
