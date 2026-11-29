const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {root, loadConfig} = require('./network-client');
const {startConfiguredServer} = require('./start-network-server');
const {run} = require('./start-two-games');
const launcher = process.argv.includes('--launcher');
let stopRequested = false;
if (launcher) {
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', value => {if (value.includes('STOP_TEST')) stopRequested = true;});
  process.stdin.resume();
}

async function main() {
  const config = loadConfig();
  const firstName = launcher ? process.env.TS3_MP_PLAYER_NAME || 'Jogador 1' : 'Jogador 1';
  const names = launcher ? [firstName, firstName === 'Jogador 2' ? 'Jogador 1' : 'Jogador 2'] : null;
  const id = crypto.randomUUID();
  const directory = path.join(root, 'artifacts/local-game-test', id);
  fs.mkdirSync(directory, {recursive: true});
  config.room = `local_${id.replaceAll('-', '').slice(0, 24)}`;
  config.server = {...config.server, bind: '127.0.0.1', httpPort: 0, eventPort: 0, chatPort: 0,
    storageDirectory: path.join(directory, 'server'),
    worldDirectory: launcher ? path.join(root, 'artifacts/baselines/Sunset Valley.sims3') :
      config.server.worldDirectory};
  let server, timer, games = [];
  try {
    const started = await startConfiguredServer(config);
    server = started.server;
    config.serverUrl = `http://127.0.0.1:${started.addresses.http.port}`;
    await run({config, names, newSession: true, localWorldDirectory: config.server.worldDirectory,
      onGameStarted: launcher ? ({pid}) => console.log(`TS3_LAUNCHER_GAME_STARTED\t${pid}`) : null,
      onStarted({games: startedGames, players, manifest}) {
        games = startedGames;
        fs.writeFileSync(path.join(directory, 'session.json'), JSON.stringify({room: config.room,
          sessionId: manifest.sessionId, transport: 'local TCP', players: players.map(player =>
            ({id: player.id, pid: player.pid, logFile: player.logFile, cache: player.cache})),
          started: new Date().toISOString()}, null, 2) + '\n');
        console.log(`Dois TS3 locais iniciados: ${players.map(player => player.pid).join(' e ')}.`);
        if (!launcher) timer = setTimeout(() => {
          console.log('Limite de 10 minutos do teste atingido; encerrando as instancias.');
          for (const game of games) if (game.child.exitCode === null) game.child.kill();
        }, 10 * 60 * 1000);
      }});
  } finally {
    if (timer) clearTimeout(timer);
    if (server) await server.close();
    console.log(`Evidencias do teste: ${directory}`);
  }
}

main().then(() => {if (launcher) process.stdin.pause();}).catch(error => {
  if (launcher) process.stdin.pause();
  if (launcher && stopRequested && error.message.includes('A primeira instancia encerrou antes')) return;
  console.error(error.stack);
  process.exitCode = 1;
});
