const fs = require('node:fs');
function walk(value) {
  if (Array.isArray(value)) { for (const item of value) walk(item); return; }
  if (!value || typeof value !== 'object') return;
  const text = JSON.stringify(value);
  if (/LoadSaveManager\.(LoadGame|CreateLoadSaveFileInfo|GetCurrentSaveGameInfo)/.test(text) && text.length < 20000) console.log(text);
  for (const item of Object.values(value)) walk(item);
}
walk(JSON.parse(fs.readFileSync('evidencias-rea-gerenciado.json', 'utf8')));
