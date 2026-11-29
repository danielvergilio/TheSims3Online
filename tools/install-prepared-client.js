const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {loadConfig} = require('./network-client');
const {assertGamesClosed, applyPendingPackage, assertRuntimeInstalled} = require('./network-launcher');

const testedLoaderSha256 = 'c7277e832f6f07af64903a99ecebab2936260cbf55eda70787c5d7b2d5b9fe60';

async function run() {
  const config = loadConfig();
  const loader = path.join(path.dirname(config.gameExecutable), 'wininet.dll');
  if (!fs.existsSync(loader) || !fs.statSync(loader).isFile())
    throw Error(`Tested Win32 ASI loader is missing: ${loader}. See docs/SETUP-AND-BUILD.md.`);
  const loaderSha256 = crypto.createHash('sha256').update(fs.readFileSync(loader)).digest('hex');
  if (loaderSha256 !== testedLoaderSha256)
    throw Error(`Existing ASI loader differs from the tested v9.7.2 build: ${loader}. Preserved; investigate before installing.`);
  assertGamesClosed();
  applyPendingPackage(config, []);
  await assertRuntimeInstalled(config, []);
  console.log('Prepared client installed and verified: loader, S3MM observer, bridge and chat overlay.');
  console.log('The mod package is staged; the launcher installs it in a disposable profile when the game starts.');
}

if (require.main === module) run().catch(error => {console.error(error.message); process.exitCode = 1;});
module.exports = {run};
