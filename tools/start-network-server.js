const path = require('node:path');
const fs = require('node:fs');
const {loadConfig, root, computeCompatibility} = require('./network-client');
const {resolveSave} = require('./game-startup');
const {createNetworkServer} = require('./network-server');

async function startConfiguredServer(config = loadConfig(), {onLog = () => {}} = {}) {
  const options = config.server || {};
  const worldDirectory = options.worldDirectory ? path.resolve(root, options.worldDirectory) :
    path.join(config.documents, 'Electronic Arts/The Sims 3/Saves', resolveSave(config.documents));
  const server = createNetworkServer({
    host: options.bind || '127.0.0.1', httpPort: options.httpPort ?? 47649,
    eventPort: options.eventPort ?? 47647, chatPort: options.chatPort ?? 47648,
    worldDirectory, storageDirectory: options.storageDirectory ? path.resolve(options.storageDirectory) : path.join(root, 'artifacts/network-server'),
    strictPackages: Boolean(options.strictPackages),
    compatibility: options.compatibility || (options.compatibilityFile ? JSON.parse(fs.readFileSync(path.resolve(options.compatibilityFile), 'utf8')) : await computeCompatibility(config)),
    onLog,
  });
  const addresses = await server.listen();
  return {server, addresses};
}

if (require.main === module) startConfiguredServer().then(({server, addresses}) => {
  console.log('Servidor multiplayer iniciado. Clientes executam o TS3; identidade, admissao e commits pertencem ao servidor.');
  console.log(JSON.stringify(addresses, null, 2));
  console.log('Mantenha este processo aberto durante a sessao.');
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => Promise.resolve(server.close()).finally(() => process.exit(0)));
}).catch(error => {console.error(error.message); process.exitCode = 1;});

module.exports = {startConfiguredServer};
