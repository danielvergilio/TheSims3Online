const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve('artifacts/second-game/Documents/Electronic Arts/The Sims 3');
const source = path.resolve('artifacts/TS3MultiplayerObservation-autoload-5.package');
const target = path.join(root, 'Mods/Packages/TS3MultiplayerObservation.package');
const packageBackupInMods = path.join(root, 'Mods/Packages/TS3MultiplayerObservation.before-autoload.package');
const packageBackupOutside = path.resolve('artifacts/second-game/TS3MultiplayerObservation.before-autoload-2.package');
const cache = path.join(root, 'scriptCache.package');

if (!fs.existsSync(source)) throw new Error(`Pacote fonte ausente: ${source}`);
if (!fs.existsSync(target)) throw new Error(`Pacote alvo ausente: ${target}`);
if (fs.existsSync(packageBackupInMods)) {
  if (!fs.existsSync(packageBackupOutside)) fs.renameSync(packageBackupInMods, packageBackupOutside);
  else fs.unlinkSync(packageBackupInMods);
}
fs.copyFileSync(source, target);
if (fs.existsSync(cache)) fs.unlinkSync(cache);
console.log('Runtime pronto: pacote autoload instalado, backup fora de Mods, cache removido.');
