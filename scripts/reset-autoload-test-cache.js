const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve('artifacts/second-game/Documents/Electronic Arts/The Sims 3');
const cache = path.join(root, 'scriptCache.package');
const backup = path.join(root, 'scriptCache.before-autoload.package');
const packageBackup = path.join(root, 'Mods/Packages/TS3MultiplayerObservation.before-autoload.package');
const packageBackupOutside = path.resolve('artifacts/second-game/TS3MultiplayerObservation.before-autoload.package');
if (fs.existsSync(cache)) {
  if (fs.existsSync(backup)) throw new Error(`Backup ja existe: ${backup}`);
  fs.renameSync(cache, backup);
  console.log(`Cache preservado em: ${backup}`);
} else {
  console.log('Cache de teste ausente');
}
if (fs.existsSync(packageBackup)) {
  if (fs.existsSync(packageBackupOutside)) throw new Error(`Backup externo ja existe: ${packageBackupOutside}`);
  fs.renameSync(packageBackup, packageBackupOutside);
  console.log(`Backup do pacote retirado de Mods: ${packageBackupOutside}`);
}
