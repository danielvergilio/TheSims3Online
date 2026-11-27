const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const release = path.join(root, 'release');
const files = [
  ['artifacts/native/TS3RingBridge.asi', 'release/TS3RingBridge.asi'],
  ['artifacts/native/TS3ChatOverlay-real.asi', 'release/TS3ChatOverlay.asi'],
  ['artifacts/native/TS3WindowLayout.exe', 'release/TS3WindowLayout.exe'],
  ['artifacts/chat-deps/imgui/LICENSE.txt', 'release/IMGUI-LICENSE.txt'],
  ['artifacts/chat-deps/minhook/LICENSE.txt', 'release/MINHOOK-LICENSE.txt'],
];
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
fs.mkdirSync(release, {recursive: true});
const manifest = path.join(release, 'native-manifest.json');
const previous = fs.existsSync(manifest) ? JSON.parse(fs.readFileSync(manifest, 'utf8')) : null;
const staged = [];
for (const [sourceRelative, targetRelative] of files) {
  const source = path.join(root, sourceRelative), target = path.join(root, targetRelative);
  const bytes = fs.readFileSync(source);
  if (fs.existsSync(target) && !fs.readFileSync(target).equals(bytes)) {
    const prior = previous?.files.find(item => item.file === targetRelative);
    const current = fs.readFileSync(target);
    if (!prior || prior.bytes !== current.length || prior.sha256 !== hash(current))
      throw Error(`Existing release file differs from the recorded manifest: ${targetRelative}`);
    fs.copyFileSync(source, target);
  } else if (!fs.existsSync(target)) fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL);
  staged.push({file: targetRelative, bytes: bytes.length, sha256: hash(bytes), source: sourceRelative});
}
const output = JSON.stringify({files: staged, scope: 'First-party native bridge, chat overlay and window layout; no game DLL or third-party ASI loader.'}, null, 2) + '\n';
fs.writeFileSync(manifest, output);
console.log(`Staged ${staged.length} native artifacts and notices in release/.`);
