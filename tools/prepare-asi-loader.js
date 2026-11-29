const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {assertGamesClosed} = require('./network-launcher');

const root = path.resolve(__dirname, '..');
const archiveUrl = 'https://github.com/ThirteenAG/Ultimate-ASI-Loader/releases/download/v9.7.2/Ultimate-ASI-Loader.zip';
const archiveSha256 = '0f34758b30eaa0efb59f7ae04100db789914e1a08891b89878b8fdb189c2a7c5';
const loaderSha256 = 'c7277e832f6f07af64903a99ecebab2936260cbf55eda70787c5d7b2d5b9fe60';
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const hashFile = file => hash(fs.readFileSync(file));

async function prepareLoader(gameExecutable, {download = fetch, extract = true, install = true} = {}) {
  const gameBin = path.dirname(path.resolve(gameExecutable));
  const target = path.join(gameBin, 'wininet.dll');
  if (install) assertGamesClosed();
  if (fs.existsSync(target)) {
    if (!fs.statSync(target).isFile() || hashFile(target) !== loaderSha256)
      throw Error(`Existing ASI loader differs from the tested Win32 build; preserved: ${target}`);
    return {target, sha256: loaderSha256, installed: false};
  }

  const directory = path.join(root, 'artifacts/asi-loader');
  const archive = path.join(directory, 'Ultimate-ASI-Loader-v9.7.2.zip');
  const extracted = path.join(directory, 'unpacked');
  const source = path.join(extracted, 'dinput8.dll');
  fs.mkdirSync(directory, {recursive: true});
  if (!fs.existsSync(archive)) {
    const response = await download(archiveUrl, {signal: AbortSignal.timeout(60000)});
    if (!response.ok) throw Error(`ASI loader download failed: HTTP ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > 20 * 1024 * 1024 || hash(bytes) !== archiveSha256)
      throw Error('Official ASI loader archive failed its pinned size/hash check.');
    fs.writeFileSync(archive, bytes, {flag: 'wx'});
  }
  if (hashFile(archive) !== archiveSha256) throw Error(`ASI loader archive differs from the pinned release: ${archive}`);
  if (!fs.existsSync(source)) {
    if (!extract) throw Error(`Win32 ASI loader not extracted: ${source}`);
    fs.mkdirSync(extracted, {recursive: true});
    const result = spawnSync('tar.exe', ['-xf', archive, '-C', extracted], {encoding: 'utf8', windowsHide: true});
    if (result.error || result.status !== 0) throw Error(`Could not extract pinned ASI loader: ${result.error?.message || result.stderr || result.status}`);
  }
  if (!fs.existsSync(source) || hashFile(source) !== loaderSha256)
    throw Error('Extracted Win32 ASI loader failed its pinned SHA-256 check.');
  if (!install) return {target, source, sha256: loaderSha256, installed: false};
  assertGamesClosed();
  fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL);
  if (hashFile(target) !== loaderSha256) throw Error(`Installed ASI loader hash differs: ${target}`);
  return {target, sha256: loaderSha256, installed: true};
}

if (require.main === module) {
  const game = process.argv[2];
  if (!game) throw Error('Usage: node .\\tools\\prepare-asi-loader.js "C:\\path\\to\\Game\\Bin\\TS3W.exe"');
  prepareLoader(game).then(result => console.log(JSON.stringify(result, null, 2)))
    .catch(error => {console.error(error.message); process.exitCode = 1;});
}
module.exports = {prepareLoader, archiveSha256, loaderSha256, hashFile};
