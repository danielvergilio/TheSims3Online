const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'artifacts', `v34-baseline-${Date.now()}`);
const files = [
  ...fs.readdirSync(path.join(root, 'probe')).filter(name => /\.(cs|csproj)$/.test(name)).map(name => `probe/${name}`),
  'tools/event-relay.js', 'tools/build-probe.js', 'tools/build-player-spawn-package.js',
  'tools/install-player-spawn.js', 'tools/start-two-games.js', 'scripts/test-player-spawn.js',
];
const manifest = {created: new Date().toISOString(), files: {}};
for (const file of files) {
  const source = path.join(root, file), target = path.join(output, file);
  const bytes = fs.readFileSync(source);
  fs.mkdirSync(path.dirname(target), {recursive: true});
  fs.writeFileSync(target, bytes, {flag: 'wx'});
  manifest.files[file] = crypto.createHash('sha256').update(bytes).digest('hex');
}
fs.writeFileSync(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(output);
