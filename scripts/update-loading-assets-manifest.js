const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const files = ['assets/loading-screen.png', 'release/TS3MultiplayerLoadingScreen.package',
  'release/TS3MultiplayerLoadingText.package', 'release/TS3MultiplayerLoadingMusic.package'];
const records = files.map(file => {
  const bytes = fs.readFileSync(path.join(root, file));
  if (file.endsWith('.png') && bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a')
    throw Error(`${file} is not a PNG.`);
  if (file.endsWith('.package') && bytes.subarray(0, 4).toString('ascii') !== 'DBPF')
    throw Error(`${file} is not a Sims 3 package.`);
  return {file, bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex')};
});
const manifest = path.join(root, 'release/loading-assets-manifest.json');
fs.writeFileSync(manifest, JSON.stringify({files: records}, null, 2) + '\n');
console.log(`Updated ${manifest}`);
for (const record of records) console.log(`${record.file} ${record.bytes} ${record.sha256}`);
