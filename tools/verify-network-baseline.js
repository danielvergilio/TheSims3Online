// Verifies real baseline distribution through the server without launching TS3.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const {loadConfig, root, computeCompatibility, prepareNetworkClient, leaveNetworkClient, fileHash} = require('./network-client');
const {resolveSave} = require('./game-startup');
const {createNetworkServer} = require('./network-server');

async function run() {
  const config = loadConfig(), compatibility = await computeCompatibility(config);
  const worldDirectory = config.server?.worldDirectory ? path.resolve(root, config.server.worldDirectory) :
    path.join(config.documents, 'Electronic Arts/The Sims 3/Saves', resolveSave(config.documents));
  const directory = path.join(root, 'artifacts/network-baseline-tests', crypto.randomUUID());
  const server = createNetworkServer({httpPort: 0, eventPort: 0, chatPort: 0, worldDirectory, compatibility, storageDirectory: path.join(directory, 'server')});
  const addresses = await server.listen();
  const clientConfig = {...config, serverUrl: `http://127.0.0.1:${addresses.http.port}`, room: 'baseline'};
  const clients = [];
  try {
    for (let number = 1; number <= 2; ++number) clients.push(await prepareNetworkClient(clientConfig, {
      documents: path.join(directory, `computer-${number}/Documents`), cacheRoot: path.join(directory, `computer-${number}/cache`), name: `Teste ${number}`, compatibility,
    }));
    assert.notEqual(clients[0].sessionDirectory, clients[1].sessionDirectory);
    assert.equal(path.basename(clients[0].sessionDirectory), path.basename(clients[1].sessionDirectory));
    let checks = 2;
    for (const file of server.world.files) for (const client of clients) {
      assert.equal(await fileHash(path.join(client.saveDirectory, ...file.path.split('/'))), file.sha256); ++checks;
    }
    const receipt = {protocol: 'TS3-MULTIPLAYER/2', actualGameLaunched: false, checks, worldManifestHash: server.world.sha256,
      files: server.world.files.length, bytesPerClient: server.world.files.reduce((sum, file) => sum + file.size, 0),
      compatibility, sessionId: clients[0].identity.sessionId,
      clients: clients.map(client => ({playerId: client.identity.playerId, slot: client.identity.slot, cache: client.sessionDirectory, saveDirectory: client.saveDirectory})),
    };
    fs.writeFileSync(path.join(root, 'artifacts/network-baseline-verification.json'), JSON.stringify(receipt, null, 2) + '\n');
    fs.writeFileSync(path.join(root, 'artifacts/server-compatibility.json'), JSON.stringify(compatibility, null, 2) + '\n');
    console.log(`Real baseline: ${checks} checks passed; ${receipt.files} files, ${receipt.bytesPerClient} bytes delivered separately to each client; no TS3 process launched.`);
  } finally {await Promise.allSettled(clients.map(leaveNetworkClient)); await server.close();}
}
run().catch(error => {console.error(error.stack); process.exitCode = 1;});
