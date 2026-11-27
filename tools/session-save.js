const fs = require('node:fs');
const path = require('node:path');

function prepareSessionSaves(sourceDocuments, documentsRoots, baseline, sessionDirectory) {
  const source = path.join(sourceDocuments, 'Electronic Arts/The Sims 3/Saves', baseline);
  if (!fs.statSync(source).isDirectory()) throw Error(`Save base ausente: ${source}`);
  const identity = path.basename(sessionDirectory);
  const save = `TS3MP-${identity.slice(0, 13)}-${identity.slice(-6)}.sims3`;
  const copies = [];
  for (const documents of [...new Set(documentsRoots.map(p => path.resolve(p)))]) {
    const target = path.join(documents, 'Electronic Arts/The Sims 3/Saves', save);
    if (fs.existsSync(target)) throw Error(`Save multiplayer ja existe: ${target}`);
    fs.cpSync(source, target, {recursive: true, force: false, errorOnExist: true});
    if (!fs.existsSync(path.join(target, 'Meta.data'))) throw Error(`Copia do save incompleta: ${target}`);
    copies.push(target);
  }
  fs.writeFileSync(path.join(sessionDirectory, 'save-manifest.json'), JSON.stringify({baseline, source, save, copies}, null, 2) + '\n', {flag: 'wx'});
  return save;
}

module.exports = {prepareSessionSaves};
