const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const entries = {
  'mscorlib.dll': 'simcore/28EE9D383A73463E.dll',
  'System.dll': 'simcore/342EE04373CF1E1C.dll',
  'System.Xml.dll': 'simcore/6AC101133051BEF1.dll',
  'Sims3Metadata.dll': 'scripts/600F9EA1DDC99FB1.dll',
  'ScriptCore.dll': 'scripts/78CF6CF5304D0C4F.dll',
  'SimIFace.dll': 'scripts/C356DF69B70ADD42.dll',
  'Sims3GameplaySystems.dll': 'gameplay/03D6C8D903CE868C.dll',
  'Sims3StoreObjects.dll': 'gameplay/0CAE1C361E05B2B3.dll',
  'Sims3GameplayObjects.dll': 'gameplay/B9C90FDC6793BC0A.dll',
  'UI.dll': 'gameplay/F7C3ADE896D4E765.dll',
};
const folder = path.resolve('artifacts/references');
fs.mkdirSync(folder, { recursive: true });
const hash = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
for (const [name, source] of Object.entries(entries)) {
  const original = path.resolve('artifacts', source), target = path.join(folder, name);
  if (fs.existsSync(target) && hash(original) !== hash(target)) throw new Error(`Referencia existente difere: ${target}`);
  if (!fs.existsSync(target)) fs.copyFileSync(original, target, fs.constants.COPYFILE_EXCL);
  if (hash(original) !== hash(target)) throw new Error(`Copia invalida: ${name}`);
  console.log(`${name} ${hash(target)}`);
}
