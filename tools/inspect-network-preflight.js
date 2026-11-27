const fs = require('node:fs');
const path = require('node:path');
const {loadConfig, root, computeCompatibility, fileHash} = require('./network-client');
async function packages(directory, prefix = '') {
  const found = [];
  if (!fs.existsSync(directory)) return found;
  for (const entry of fs.readdirSync(directory, {withFileTypes: true})) {
    const file = path.join(directory, entry.name), name = prefix + entry.name;
    if (entry.isDirectory()) found.push(...await packages(file, name + '/'));
    else if (entry.isFile() && /\.package$/i.test(entry.name)) found.push({name, sha256: await fileHash(file)});
  }
  return found;
}
async function run() {
  const config = loadConfig();
  for (const documents of [config.documents, path.join(root, 'artifacts/second-game/Documents')]) {
    console.log(JSON.stringify({documents, compatibility: await computeCompatibility(config, documents),
      packages: await packages(path.join(documents, 'Electronic Arts/The Sims 3/Mods'))}, null, 2));
  }
}
run().catch(error => {console.error(error); process.exitCode = 1;});
