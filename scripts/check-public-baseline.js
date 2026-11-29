const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {worldManifest} = require('../tools/network-artifact-store');

const root = path.resolve(__dirname, '..');
const save = 'Sunset Valley.sims3';
const directory = path.join(root, 'artifacts', 'baselines', save);
const manifestFile = path.join(root, 'artifacts', 'baselines', 'Sunset Valley.manifest.json');
const expectedNames = [
  '1a5tf1l3.dat', 'Meta.data', 'Sunset Valley_0x0859db3c.nhd',
  'Sunset Valley_0x0859db3cExportDB.package', 'TravelDB.package',
].sort();

function currentManifest() {
  const world = worldManifest(directory);
  assert.deepEqual(world.files.map(file => file.path).sort(), expectedNames);
  return {schemaVersion: 1, save, worldManifestSha256: world.sha256,
    bytes: world.files.reduce((sum, file) => sum + file.size, 0), files: world.files};
}

function verify() {
  const expected = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const actual = currentManifest();
  assert.deepEqual(actual, expected, 'Published baseline differs from its manifest');
  return actual;
}

if (require.main === module) {
  if (process.argv[2] === '--write')
    fs.writeFileSync(manifestFile, JSON.stringify(currentManifest(), null, 2) + '\n', {encoding: 'utf8', flag: 'wx'});
  else if (process.argv.length !== 2) throw Error('Usage: node .\\scripts\\check-public-baseline.js [--write]');
  const manifest = verify();
  console.log(`Baseline verified: ${manifest.files.length} files, ${manifest.bytes} bytes, world SHA-256 ${manifest.worldManifestSha256}`);
}
module.exports = {verify};
