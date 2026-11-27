const fs = require('node:fs');
const file = 'artifacts/references/Sims3GameplaySystems.dll';
const bytes = fs.readFileSync(file);
const text = bytes.toString('latin1');
const names = new Set();
for (const match of text.matchAll(/[A-Za-z_][A-Za-z0-9_]{4,100}/g)) {
  if (/InteractionEvent|InteractionQueued|UserDirectedInteraction|InteractionStarted|InteractionCancelled/i.test(match[0])) names.add(match[0]);
}
console.log([...names].sort().join('\n'));
