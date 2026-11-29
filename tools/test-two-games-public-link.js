const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {root, loadConfig, request} = require('./network-client');
const {startConfiguredServer} = require('./start-network-server');
const {startHostBridge, startClientBridge} = require('./direct-link/transport-bridge');
const {openHttpTunnel} = require('./direct-link/tunnel');
const {run} = require('./start-two-games');

async function main() {
  const config = loadConfig();
  const id = crypto.randomUUID();
  const directory = path.join(root, 'artifacts/public-link-game-test', id);
  fs.mkdirSync(directory, {recursive: true});
  config.room = `link_${id.replaceAll('-', '').slice(0, 24)}`;
  config.server = {...config.server, bind: '127.0.0.1', httpPort: 0, eventPort: 0, chatPort: 0,
    storageDirectory: path.join(directory, 'server')};
  let server, host, tunnel, client, timer, metrics, games = [];
  try {
    const diagnostic = event => fs.appendFileSync(path.join(directory, 'transport.jsonl'), JSON.stringify({at: new Date().toISOString(), ...event}) + '\n');
    const started = await startConfiguredServer(config, {onLog: diagnostic});
    server = started.server;
    metrics = setInterval(() => diagnostic({type: 'relay-queues', peers: [...server.relay.peers.entries()].map(([id, peer]) => ({
      id, last: peer.last, control: peer.control.length, critical: peer.critical.length, replay: peer.replay.length,
      ordinary: peer.queue.length, offered: peer.delivery?.item.eventType || null,
      controlTypes: peer.control.map(event => event.eventType), criticalTypes: peer.critical.map(event => event.eventType),
      ordinaryTypes: Object.fromEntries([...new Set(peer.queue.map(event => event.eventType))].map(type =>
        [type, peer.queue.filter(event => event.eventType === type).length])),
    }))}), 10000);
    metrics.unref();
    const ports = started.addresses;
    config.serverUrl = `http://127.0.0.1:${ports.http.port}`;
    host = await startHostBridge({httpPort: ports.http.port, eventPort: ports.event.port, chatPort: ports.chat.port});
    tunnel = await openHttpTunnel(host.port);
    tunnel.child.once('exit', (code, signal) => diagnostic({type: 'tunnel-exit', code, signal}));
    client = await startClientBridge({publicUrl: tunnel.url, secret: host.secret, onLog: diagnostic});
    const status = await request(client.serverUrl, '/status');
    if (status.protocol !== 'TS3-MULTIPLAYER/2') throw Error('Public bridge returned an incompatible protocol.');
    console.log(`Sala isolada ${config.room}; cliente 1 local, cliente 2 via HTTPS/WSS externo.`);
    await run({config, serverUrls: [config.serverUrl, client.serverUrl], newSession: true,
      localWorldDirectory: config.server.worldDirectory,
      onStarted({games: startedGames, players, manifest}) {
        games = startedGames;
        fs.writeFileSync(path.join(directory, 'session.json'), JSON.stringify({room: config.room,
          sessionId: manifest.sessionId, transport: 'public HTTPS/WSS tunnel',
          players: players.map(player => ({id: player.id, pid: player.pid, logFile: player.logFile,
            cache: player.cache})), started: new Date().toISOString()}, null, 2) + '\n');
        console.log(`Dois TS3 iniciados: ${players.map(player => player.pid).join(' e ')}.`);
        timer = setTimeout(() => {
          console.log('Limite de 10 minutos do teste atingido; encerrando as instancias iniciadas aqui.');
          for (const game of games) if (game.child.exitCode === null) game.child.kill();
        }, 10 * 60 * 1000);
      }});
  } finally {
    if (timer) clearTimeout(timer);
    if (metrics) clearInterval(metrics);
    if (client) await client.close();
    if (tunnel) await tunnel.close();
    if (host) await host.close();
    if (server) await server.close();
    console.log(`Evidencias do teste: ${directory}`);
  }
}

main().catch(error => {console.error(error.stack); process.exitCode = 1;});
