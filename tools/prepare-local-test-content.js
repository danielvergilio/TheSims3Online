const fs = require('node:fs');
const path = require('node:path');

function prepareLocalTestContent(sourceDocuments, targetDocuments) {
  const source = path.resolve(sourceDocuments, 'Electronic Arts/The Sims 3/Mods');
  const target = path.resolve(targetDocuments, 'Electronic Arts/The Sims 3/Mods');
  if (source === target) throw Error('O perfil de teste deve ser separado do principal.');
  const wanted = new Map();
  function collect(directory, relative = '', records = new Map()) {
    if (!fs.existsSync(directory)) return records;
    for (const entry of fs.readdirSync(directory, {withFileTypes: true})) {
      const key = relative + entry.name, file = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) throw Error('Links em Mods nao sao suportados no perfil de teste.');
      if (entry.isDirectory()) collect(file, key + '/', records);
      else if (entry.isFile() && (/\.package$/i.test(entry.name) || key.toLowerCase() === 'resource.cfg')) records.set(key.toLowerCase(), {key, file});
    }
    return records;
  }
  collect(source, '', wanted);
  const installed = collect(target);
  // Validate everything before adding files; never replace a different user package.
  for (const [key, entry] of installed) {
    const original = wanted.get(key);
    if (!original || !fs.readFileSync(original.file).equals(fs.readFileSync(entry.file)))
      throw Error(`Conteudo diferente no perfil secundario: ${entry.key}. Preserve/alinhe esse arquivo antes do teste.`);
  }
  const copied = [];
  for (const [key, entry] of wanted) {
    if (installed.has(key)) continue;
    const destination = path.resolve(target, ...entry.key.split('/'));
    if (!destination.startsWith(target + path.sep)) throw Error('Destino do conteudo escapou do perfil de teste.');
    fs.mkdirSync(path.dirname(destination), {recursive: true});
    fs.copyFileSync(entry.file, destination, fs.constants.COPYFILE_EXCL); copied.push(entry.key);
  }
  return copied;
}
module.exports = {prepareLocalTestContent};
