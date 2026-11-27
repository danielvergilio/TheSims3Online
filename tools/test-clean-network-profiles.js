const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const {createRuntimeProfile} = require('./runtime-profile');
const {computeCompatibility, prepareNetworkClient, leaveNetworkClient, networkEnvironment} = require('./network-client');
const {createNetworkServer} = require('./network-server');

async function run() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ts3-clean-network-'));
  const config = {documents: path.join(directory, 'personal/Documents'), gameExecutable: path.join(directory, 'Game/Bin/TS3W.exe'),
    room: 'clean', playerName: 'Test', identityDirectory: path.join(directory, 'identities')};
  const write = (file, value) => {fs.mkdirSync(path.dirname(file), {recursive: true}); fs.writeFileSync(file, value);};
  write(config.gameExecutable, 'inert test fixture, never executed');
  write(path.join(path.dirname(config.gameExecutable), 'skuversion.txt'), 'GameVersion = 1.67.2.024037\r\nCode:0.Steam-0.0.32\r\n');
  const personalGame = path.join(config.documents, 'Electronic Arts/The Sims 3');
  const mod = path.join(personalGame, 'Mods/Packages/personal.package');
  write(mod, 'personal mod'); write(path.join(personalGame, 'Mods/Resource.cfg'), 'PackedFile Packages/*.package');
  write(path.join(personalGame, 'DCCache/personal.dbc'), 'personal CC');
  write(path.join(personalGame, 'InstalledWorlds/personal.world'), 'personal world');
  write(path.join(personalGame, 'Options.ini'), '[Options]\r\nfullscreen = 0\r\n');
  const baseline = path.join(directory, 'server-world'); write(path.join(baseline, 'Meta.data'), 'canonical baseline');
  const compatibility = await computeCompatibility(config);
  const server = createNetworkServer({httpPort: 0, eventPort: 0, chatPort: 0, compatibility, worldDirectory: baseline, storageDirectory: path.join(directory, 'server')});
  const addresses = await server.listen(); config.serverUrl = `http://127.0.0.1:${addresses.http.port}`;
  const profiles = [], clients = []; let checks = 0;
  const check = (value, message) => {assert.ok(value, message); ++checks;};
  try {
    for (const source of [config.documents, path.join(directory, 'second/Documents')]) {
      const profile = createRuntimeProfile(source, {runtimeRoot: path.join(directory, 'runtime')}); profiles.push(profile);
      const client = await prepareNetworkClient(config, {documents: profile.documents, identityDocuments: source, cacheRoot: path.join(directory, 'cache')}); clients.push(client);
      check(profile.verify(), 'downloaded world is accepted in a verified clean runtime');
      check(client.identityDocuments === source && client.documents === profile.documents, 'identity and actual Documents remain separate');
      check(fs.readFileSync(path.join(client.saveDirectory, 'Meta.data'), 'utf8') === 'canonical baseline', 'world arrives from the server without personal content');
      const env = networkEnvironment(client);
      check(env.TS3_TEST_DOCUMENTS === profile.documents && env.TS3_MP_DOCUMENTS === profile.documents, 'both clients use only their own clean Documents');
      check(!fs.existsSync(path.join(profile.gameDirectory, 'DCCache')) && !fs.existsSync(path.join(profile.gameDirectory, 'InstalledWorlds')), 'personal CC and worlds never enter the runtime');
    }
    check(clients[0].identity.slot === 1 && clients[1].identity.slot === 2 && clients[0].documents !== clients[1].documents, 'same-PC clients receive independent clean profiles and unique slots');
    check(fs.readFileSync(mod, 'utf8') === 'personal mod' && fs.readFileSync(path.join(personalGame, 'DCCache/personal.dbc'), 'utf8') === 'personal CC', 'personal mod and CC bytes remain untouched');
    console.log(`Clean network profiles: ${checks} checks passed; actual compatibility/JOIN/download for two clean runtimes despite personal Mods/CC; no TS3 started.`);
  } finally {
    await Promise.allSettled(clients.map(leaveNetworkClient)); await server.close();
    for (const profile of profiles) profile.dispose();
    const resolved = path.resolve(directory);
    if (path.dirname(resolved) !== path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith('ts3-clean-network-')) throw Error('Unsafe fixture cleanup.');
    fs.rmSync(resolved, {recursive: true, force: true});
  }
}
run().catch(error => {console.error(error.stack); process.exitCode = 1;});
