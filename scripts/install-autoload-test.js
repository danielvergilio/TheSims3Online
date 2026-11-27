const fs = require('node:fs');
const path = require('node:path');

const source = path.resolve('artifacts/TS3MultiplayerObservation-autoload.package');
const target = path.resolve('artifacts/second-game/Documents/Electronic Arts/The Sims 3/Mods/Packages/TS3MultiplayerObservation.package');
const backup = path.resolve('artifacts/second-game/Documents/Electronic Arts/The Sims 3/Mods/Packages/TS3MultiplayerObservation.before-autoload.package');

if (!fs.existsSync(source)) throw new Error(`Pacote ausente: ${source}`);
if (!fs.existsSync(target)) throw new Error(`Pacote alvo ausente: ${target}`);
if (!fs.existsSync(backup)) fs.copyFileSync(target, backup, fs.constants.COPYFILE_EXCL);
fs.copyFileSync(source, target);
console.log(`Pacote de autoload instalado no perfil de teste: ${target}`);
console.log(`Backup preservado: ${backup}`);
