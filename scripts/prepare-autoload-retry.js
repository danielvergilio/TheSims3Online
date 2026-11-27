const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve('artifacts/second-game/Documents/Electronic Arts/The Sims 3');
const cache = path.join(root, 'scriptCache.package');
const packageBackup = path.join(root, 'Mods/Packages/TS3MultiplayerObservation.before-autoload.package');
const packageBackupOutside = path.resolve('artifacts/second-game/TS3MultiplayerObservation.before-autoload.package');

if (fs.existsSync(packageBackup)) {
  if (fs.existsSync(packageBackupOutside)) throw new Error(`Backup externo ja existe: ${packageBackupOutside}`);
  fs.renameSync(packageBackup, packageBackupOutside);
}
if (fs.existsSync(cache)) fs.unlinkSync(cache);
console.log('Perfil pronto: backup fora de Mods e cache removido; o pacote novo permanece instalado.');
