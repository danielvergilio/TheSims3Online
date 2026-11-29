const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const gameDirectory = path.resolve(process.argv[2] || '');
const saveName = process.argv[3] || 'Sunset Valley.sims3';
if (!process.argv[2] || !/^[^\\/]+\.sims3$/i.test(saveName))
  throw Error('Uso: node .\\scripts\\adopt-prepared-base.js "<perfil>/Documents/Electronic Arts/The Sims 3" "Sunset Valley.sims3"');

const profileRoot = path.resolve(gameDirectory, '../../..');
const marker = path.join(profileRoot, '.ts3mp-profile.json');
const record = JSON.parse(fs.readFileSync(marker, 'utf8'));
if (path.basename(profileRoot) !== record.id || path.resolve(profileRoot, 'Documents/Electronic Arts/The Sims 3') !== gameDirectory)
  throw Error('Perfil temporario invalido.');

const log = fs.readFileSync(path.join(gameDirectory, 'TS3MultiplayerObservation.log'), 'utf8');
const sweeps = log.split(/\r?\n/).filter(line => line.includes('dead-world sweep cycle='));
const lastSweep = sweeps[sweeps.length - 1] || '';
if (!log.includes('baseline preparation ready nativeProductFlags=1') ||
    !log.includes('baseline preparation cleanup complete') ||
    !lastSweep.includes('nonPlayerSims=0') || !lastSweep.includes('nonPlayerHouseholds=0') ||
    !lastSweep.includes('nonPlayerDescriptions=0') || !lastSweep.includes('invariant=True'))
  throw Error('O log nao confirma jogo base e limpeza completa. Save nao adotado.');

const source = path.join(gameDirectory, 'Saves', saveName);
if (!fs.statSync(source).isDirectory()) throw Error('Save de origem ausente.');
const names = fs.readdirSync(source);
if (!names.includes('Meta.data') || !names.some(name => /\.nhd$/i.test(name))) throw Error('Save incompleto.');
for (const name of names) {
  const info = fs.lstatSync(path.join(source, name));
  if (!info.isFile() || info.isSymbolicLink()) throw Error(`Entrada invalida no save: ${name}`);
}

const target = path.join(root, 'artifacts/baselines', saveName);
if (fs.existsSync(target)) throw Error(`Base ja existe; preservada: ${target}`);
fs.mkdirSync(path.dirname(target), {recursive: true});
fs.cpSync(source, target, {recursive: true, errorOnExist: true, force: false});
for (const name of names) {
  const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  if (hash(path.join(source, name)) !== hash(path.join(target, name)))
    throw Error(`Copia divergente: ${name}`);
}

const configFile = path.join(root, 'multiplayer.config.json');
const config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
if (!config.server || typeof config.server !== 'object') throw Error('Configuracao de servidor invalida.');
config.server.worldDirectory = target;
fs.writeFileSync(configFile, JSON.stringify(config, null, 2) + '\n', 'utf8');
console.log(`Base adotada: ${target}; ${names.length} arquivos verificados por SHA-256.`);
console.log(`Servidor configurado: ${configFile}`);
console.log(lastSweep);
