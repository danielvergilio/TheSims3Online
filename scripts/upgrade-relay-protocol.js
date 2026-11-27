const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
for (const file of ['tools/event-relay.js', 'tools/test-event-relay.js', 'tools/start-two-games.js', 'scripts/test-player-spawn.js']) {
  const target = path.join(root, file);
  const original = fs.readFileSync(target, 'utf8');
  const updated = original.replace(/TS3-EVENT-RELAY\/[234567]/g, 'TS3-EVENT-RELAY/8');
  fs.writeFileSync(target, updated, 'utf8');
  if (fs.readFileSync(target, 'utf8') !== updated) throw Error(`Falha ao atualizar ${file}`);
}
