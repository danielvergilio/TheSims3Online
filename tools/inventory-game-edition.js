const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {readGameVersion} = require('./game-version-policy');

const args = process.argv.slice(2);
if (args.length !== 2 || args[0] !== '--exe')
  throw Error('Uso: node .\\tools\\inventory-game-edition.js --exe CAMINHO_PARA_TS3_EXE');
const executable = path.resolve(args[1]);
const gameBin = path.dirname(executable);
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const files = [executable, ...['simcore.package', 'scripts.package', 'gameplay.package'].map(name => path.join(gameBin, name))];
const inventory = {version: readGameVersion(executable), files: files.map(file => {
  const info = fs.statSync(file);
  if (!info.isFile()) throw Error(`Nao e arquivo regular: ${file}`);
  return {name: path.basename(file), bytes: info.size, sha256: hash(file)};
})};
console.log(JSON.stringify(inventory, null, 2));
