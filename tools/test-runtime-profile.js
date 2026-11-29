const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const {createRuntimeProfile} = require('./runtime-profile');
const {validatePolicyText, parseOptions} = require('./session-policy');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ts3-runtime-profile-test-'));
const source = path.join(directory, 'personal/Documents'), game = path.join(source, 'Electronic Arts/The Sims 3');
const runtimeRoot = path.join(directory, 'runtime'), packageSource = path.join(directory, 'trusted/Multiplayer.package');
const musicSource = path.join(directory, 'trusted/Music.package');
const textSource = path.join(directory, 'trusted/Text.package');
const screenSource = path.join(directory, 'trusted/Screen.package');
let checks = 0;
const check = (value, message) => {assert.ok(value, message); ++checks;};
const throws = (fn, pattern) => {assert.throws(fn, pattern); ++checks;};
function write(file, contents) {fs.mkdirSync(path.dirname(file), {recursive: true}); fs.writeFileSync(file, contents);}
function snapshot(root) {
  const files = [];
  function walk(folder) {
    for (const entry of fs.readdirSync(folder, {withFileTypes: true}).sort((a, b) => a.name.localeCompare(b.name))) {
      const filename = path.join(folder, entry.name);
      if (entry.isDirectory()) walk(filename);
      else files.push([path.relative(root, filename), crypto.createHash('sha256').update(fs.readFileSync(filename)).digest('hex')]);
    }
  }
  walk(root); return files;
}
let first, second, fallback, withMusic, withText, withScreen;
try {
  write(path.join(game, 'Options.ini'), '[Options]\r\nresolution = 1600 900 0\r\nmusicvolume = 42\r\nenableaging = 1\r\n');
  for (const file of ['Mods/Resource.cfg', 'Mods/Packages/personal.package', 'DCCache/cc.dbc', 'DCBackup/old.package',
    'InstalledWorlds/custom.world', 'SavedSims/custom.sim', 'Collections/custom.collection', 'UserPresets.package', 'scriptCache.package', 'Saves/Personal.sims3/Meta.data'])
    write(path.join(game, file), 'personal sentinel ' + file);
  write(packageSource, 'trusted multiplayer fixture');
  write(musicSource, 'trusted music fixture');
  write(textSource, 'trusted text fixture');
  write(screenSource, 'trusted screen fixture');
  const before = snapshot(source);
  first = createRuntimeProfile(source, {runtimeRoot, packageSource});
  second = createRuntimeProfile(source, {runtimeRoot, packageSource});
  withMusic = createRuntimeProfile(source, {runtimeRoot, packageSource, musicSource});
  check(withMusic.verify(), 'optional loading music is accepted in the clean profile');
  check(fs.readFileSync(path.join(withMusic.gameDirectory, 'Mods/Resource.cfg'), 'utf8').includes('PackedFile Packages/TS3MultiplayerLoadingMusic.package'), 'resource search includes the optional music package');
  const runtimeMusic = path.join(withMusic.gameDirectory, 'Mods/Packages/TS3MultiplayerLoadingMusic.package');
  fs.writeFileSync(runtimeMusic, 'modified music package');
  throws(() => withMusic.verify(), /Pacote de musica/);
  fs.copyFileSync(musicSource, runtimeMusic);
  check(withMusic.verify(), 'restored music package passes hash verification');
  withText = createRuntimeProfile(source, {runtimeRoot, packageSource, musicSource, textSource});
  check(withText.verify(), 'optional loading text is accepted alongside music');
  check(fs.readFileSync(path.join(withText.gameDirectory, 'Mods/Resource.cfg'), 'utf8').includes('PackedFile Packages/TS3MultiplayerLoadingText.package'), 'resource search includes the optional text package');
  const runtimeText = path.join(withText.gameDirectory, 'Mods/Packages/TS3MultiplayerLoadingText.package');
  fs.writeFileSync(runtimeText, 'modified text package');
  throws(() => withText.verify(), /Pacote de textos/);
  fs.copyFileSync(textSource, runtimeText);
  check(withText.verify(), 'restored text package passes hash verification');
  withScreen = createRuntimeProfile(source, {runtimeRoot, packageSource, musicSource, textSource, screenSource});
  check(withScreen.verify(), 'loading screen package is accepted alongside music and captions');
  check(fs.readFileSync(path.join(withScreen.gameDirectory, 'Mods/Resource.cfg'), 'utf8').includes('PackedFile Packages/TS3MultiplayerLoadingScreen.package'), 'resource search includes the optional screen package');
  const runtimeScreen = path.join(withScreen.gameDirectory, 'Mods/Packages/TS3MultiplayerLoadingScreen.package');
  fs.writeFileSync(runtimeScreen, 'modified screen package');
  throws(() => withScreen.verify(), /Pacote da tela de carregamento/);
  fs.copyFileSync(screenSource, runtimeScreen);
  check(withScreen.verify(), 'restored screen package passes hash verification');
  check(first.directory !== second.directory && first.documents !== second.documents, 'each initialization has a distinct clean profile');
  check(first.sourceDocuments === source && first.documents === path.join(first.directory, 'Documents'), 'runtime exposes source identity separately from temporary documents');
  const options = fs.readFileSync(path.join(first.gameDirectory, 'Options.ini'), 'utf8');
  check(validatePolicyText(options), 'temporary options contain mandatory multiplayer policy');
  check(parseOptions(options).get('resolution') === '1600 900 0' && parseOptions(options).get('musicvolume') === '42', 'visual/audio preferences are preserved');
  check(fs.readFileSync(path.join(first.gameDirectory, 'Mods/Resource.cfg'), 'utf8') === 'Priority 500\r\nPackedFile Packages/TS3MultiplayerObservation.package\r\n', 'resource search loads exactly the mod package');
  check(fs.readdirSync(path.join(first.gameDirectory, 'Mods/Packages')).join() === 'TS3MultiplayerObservation.package', 'no personal mod enters the runtime');
  check(fs.readFileSync(path.join(first.gameDirectory, 'Mods/Packages/TS3MultiplayerObservation.package'), 'utf8') === 'trusted multiplayer fixture', 'only trusted multiplayer bytes are copied');
  for (const name of ['DCCache', 'DCBackup', 'InstalledWorlds', 'SavedSims', 'Collections', 'UserPresets.package', 'scriptCache.package'])
    check(!fs.existsSync(path.join(first.gameDirectory, name)), 'personal content excluded: ' + name);
  check(fs.readdirSync(path.join(first.gameDirectory, 'Saves')).length === 0 && fs.readdirSync(path.join(first.gameDirectory, 'Library')).length === 0, 'save and family directories start empty for server downloads');
  write(path.join(first.gameDirectory, 'Saves/Network.sims3/Meta.data'), 'downloaded baseline');
  check(first.verify() === true, 'verified clean profile permits downloaded baseline saves');
  const runtimeResource = path.join(first.gameDirectory, 'Mods/Resource.cfg');
  const originalResource = fs.readFileSync(runtimeResource);
  fs.writeFileSync(runtimeResource, 'PackedFile Packages/*.package\r\n');
  throws(() => first.verify(), /Resource.cfg/);
  fs.writeFileSync(runtimeResource, originalResource);
  const extraPackage = path.join(first.gameDirectory, 'Mods/Packages/untrusted.package');
  write(extraPackage, 'untrusted bytes');
  throws(() => first.verify(), /Conteudo inesperado/);
  fs.unlinkSync(extraPackage);
  const runtimePackage = path.join(first.gameDirectory, 'Mods/Packages/TS3MultiplayerObservation.package');
  fs.writeFileSync(runtimePackage, 'modified multiplayer package');
  throws(() => first.verify(), /Pacote multiplayer/);
  fs.copyFileSync(packageSource, runtimePackage);
  const runtimeCc = path.join(first.gameDirectory, 'DCCache');
  fs.mkdirSync(runtimeCc);
  throws(() => first.verify(), /Conteudo inesperado/);
  fs.rmdirSync(runtimeCc);
  check(JSON.stringify(snapshot(source)) === JSON.stringify(before), 'personal profile remains byte-for-byte intact');
  const marker = path.join(first.directory, '.ts3mp-profile.json'), originalMarker = fs.readFileSync(marker, 'utf8');
  fs.writeFileSync(marker, JSON.stringify({version: 1, id: 'other', sourceDocuments: source}));
  throws(() => first.verify(), /Identidade/);
  throws(() => first.dispose(), /Identidade/);
  check(fs.existsSync(first.documents) && fs.existsSync(second.documents), 'invalid marker preserves both runtime profiles');
  fs.writeFileSync(marker, originalMarker);
  const outside = path.join(directory, 'outside'); write(path.join(outside, 'keep'), 'outside sentinel');
  const link = path.join(first.gameDirectory, 'external'); fs.symlinkSync(outside, link, 'junction');
  throws(() => first.verify(), /link/);
  throws(() => first.dispose(), /link/);
  check(fs.readFileSync(path.join(outside, 'keep'), 'utf8') === 'outside sentinel', 'cleanup cannot traverse an external junction');
  fs.unlinkSync(link);
  check(first.dispose() && !fs.existsSync(first.directory), 'dispose removes only its own marked directory');
  check(first.dispose() === false && fs.existsSync(second.documents), 'dispose is idempotent and preserves another active profile');
  check(JSON.stringify(snapshot(source)) === JSON.stringify(before), 'cleanup preserves all personal files');
  throws(() => createRuntimeProfile(source, {runtimeRoot: path.join(source, 'runtime'), packageSource}), /separado/);
  check(!fs.existsSync(path.join(source, 'runtime')), 'invalid target is rejected before any personal write');
  // Directory junctions exercise source ancestor validation without requiring file-symlink privileges.
  const linkedSource = path.join(directory, 'linked-documents'); fs.symlinkSync(source, linkedSource, 'junction');
  throws(() => createRuntimeProfile(linkedSource, {runtimeRoot, packageSource}), /Links/);
  fs.unlinkSync(linkedSource);
  const emptySource = path.join(directory, 'missing-documents');
  fallback = createRuntimeProfile(emptySource, {runtimeRoot, packageSource});
  check(validatePolicyText(fs.readFileSync(path.join(fallback.gameDirectory, 'Options.ini'), 'utf8')), 'a new player receives valid defaults without a personal Options.ini');
  check(!fs.existsSync(emptySource), 'fallback does not create a personal Documents tree');
  const badDocuments = path.join(directory, 'bad/Documents');
  const badOptions = path.join(badDocuments, 'Electronic Arts/The Sims 3/Options.ini');
  write(badOptions, '[Options]\r\nenableaging=1\r\nenableaging=0\r\n');
  const count = fs.readdirSync(runtimeRoot).length;
  throws(() => createRuntimeProfile(badDocuments, {runtimeRoot, packageSource}), /duplicada/);
  check(fs.readdirSync(runtimeRoot).length === count, 'invalid preferences do not leave a partially created runtime');
  console.log(`Runtime profile: ${checks} checks passed; clean content, preferences/policy, independent profiles, source preservation and guarded cleanup.`);
} finally {
  for (const profile of [first, second, fallback, withMusic, withText, withScreen]) if (profile) profile.dispose();
  const resolved = path.resolve(directory);
  if (path.dirname(resolved) !== path.resolve(os.tmpdir()) || !path.basename(resolved).startsWith('ts3-runtime-profile-test-')) throw Error('Unsafe fixture cleanup.');
  fs.rmSync(resolved, {recursive: true, force: true});
}
