const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const source = path.join(root, 'artifacts/TS3MultiplayerObservation-v35.package');
const sha256 = crypto.createHash('sha256').update(fs.readFileSync(source)).digest('hex');
const marker = path.join(root, 'artifacts/player-package-update.pending');
fs.writeFileSync(marker, JSON.stringify({source, sha256, reason: process.argv[2] || 'Atualizacao do pacote multiplayer'}, null, 2) + '\n');
console.log(`Pacote preparado para instalar no próximo início pelo atalho: ${sha256}`);
