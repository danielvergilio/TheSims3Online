const fs = require('node:fs');
const path = require('node:path');

const directory = path.resolve(process.argv[2] || '');
if (!directory.includes(`${path.sep}artifacts${path.sep}public-link-game-test${path.sep}`))
  throw Error('Expected a public-link-game-test directory.');
const state = JSON.parse(fs.readFileSync(path.join(directory, 'server/active-room.json'), 'utf8'));
const summary = {room: state.roomId, clock: state.clock,
  players: state.players.map(player => ({slot: player.slot, incarnation: player.incarnation,
    checkpoint: player.checkpoint?.revision || null, everSpawned: player.everSpawned}))};
console.log(JSON.stringify(summary, null, 2));
