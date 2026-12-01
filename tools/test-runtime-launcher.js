const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const {EventEmitter} = require('node:events');
const {createRuntimeProfile} = require('./runtime-profile');
const {launchClient, finishRuntimeProfile} = require('./network-launcher');
const {assertProfileAvailable} = require('./network-recovery-client');

async function run() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ts3-runtime-launcher-'));
  const sourceDocuments = path.join(directory, 'personal/Documents'), gameBin = path.join(directory, 'Game/Bin');
  fs.mkdirSync(gameBin, {recursive: true});
  fs.writeFileSync(path.join(gameBin, 'skuversion.txt'), 'GameVersion = 1.67.2.024037\r\nCode:0.Steam-0.0.32\r\n');
  const packageSource = path.join(directory, 'known.package'); fs.writeFileSync(packageSource, 'known multiplayer fixture');
  const config = {gameExecutable: path.join(gameBin, 'TS3W.exe'), serverUrl: 'http://127.0.0.1:123', room: 'test', identityDirectory: path.join(directory, 'identities')};
  const profile = createRuntimeProfile(sourceDocuments, {packageSource, runtimeRoot: path.join(directory, 'runtime')});
  const client = {documents: profile.documents, identityDocuments: sourceDocuments, sessionDirectory: path.join(directory, 'cache'), saveName: 'TS3MP-fixture.sims3',
    serverUrl: config.serverUrl, room: config.room, identity: {slot: 1, playerId: 7, connectionNonce: 8, token: 'fixture', eventPort: 123, chatPort: 124, sessionId: 'fixture', incarnation: 1}};
  let checks = 0, calls = 0;
  const child = new EventEmitter(); child.pid = process.pid;
  const check = (value, message) => {assert.ok(value, message); ++checks;};
  const startProcess = (executable, args, options) => {
    ++calls;
    check(executable === config.gameExecutable && args.includes('-worldFile:"TS3MP-fixture.sims3"'), 'save startup remains intact');
    check(options.env.TS3_TEST_DOCUMENTS === profile.documents && options.env.TS3_MP_DOCUMENTS === profile.documents,
      'even the first player redirects engine and mod into the clean runtime');
    check(fs.existsSync(path.join(profile.gameDirectory, 'Library', 'TS3MP-open-cas.flag')),
      'a new player without a personal package opens the customized CAS by default');
    process.nextTick(() => child.emit('spawn')); return child;
  };
  try {
    assert.throws(() => launchClient(config, client, {startProcess}), /temporario limpo/); ++checks;
    check(calls === 0, 'a raw personal profile can never spawn a game');
    const game = launchClient(config, client, {runtimeProfile: profile, startProcess}); await game.started;
    assert.throws(() => assertProfileAvailable(config, sourceDocuments), /instancia aberta/); ++checks;
    check(fs.existsSync(profile.directory), 'the profile survives while its process is running');
    fs.writeFileSync(path.join(profile.gameDirectory, 'TS3MultiplayerObservation.log'), 'diagnostic from this runtime');
    child.emit('exit', 0); await game.done; await new Promise(resolve => setImmediate(resolve));
    assert.doesNotThrow(() => assertProfileAvailable(config, sourceDocuments)); ++checks;
    const log = finishRuntimeProfile(client, profile);
    check(fs.readFileSync(log, 'utf8') === 'diagnostic from this runtime', 'managed diagnostics survive temporary profile removal');
    check(!fs.existsSync(profile.directory), 'only the runtime is disposed after process exit');
    check(!fs.existsSync(sourceDocuments), 'launcher never creates or modifies the personal Documents tree');
    console.log(`Runtime launcher: ${checks} checks passed; clean-profile requirement, forced redirection, stable locks and diagnostic cleanup; no TS3 started.`);
  } finally {
    if (fs.existsSync(profile.directory)) profile.dispose();
    const resolved = path.resolve(directory);
    if (path.dirname(resolved) !== path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith('ts3-runtime-launcher-')) throw Error('Unsafe fixture cleanup.');
    fs.rmSync(resolved, {recursive: true, force: true});
  }
}
run().catch(error => {console.error(error.stack); process.exitCode = 1;});
