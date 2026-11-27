const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {deriveClaims} = require('./server-wire-claims');
const root = path.resolve(__dirname, '../artifacts/network-server/6f3541de-7e1e-4459-bf94-2fa358797073/artifacts/actions');
let count = 0;
for (const name of fs.readdirSync(root)) {
  const match = /^(\d+)-(\d+)\.wire$/.exec(name); if (!match) continue;
  const claims = deriveClaims(fs.readFileSync(path.join(root, name), 'utf8'), match[1]);
  assert.ok(claims.has(`sim:${match[1]}`)); ++count;
}
assert.ok(count > 0, 'Expected prior real TS3 action recordings');
console.log(`Recorded TS3 claims: ${count} real captured action graphs parsed structurally without loading the game.`);
