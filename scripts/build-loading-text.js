const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');

const root = path.resolve(__dirname, '..');
const gameRoot = process.argv[2];
if (!gameRoot) throw Error('Usage: node .\\scripts\\build-loading-text.js GAME_ROOT');
const phrases = JSON.parse(fs.readFileSync(path.resolve(process.argv[3] || path.join(root, 'loading-text.json')), 'utf8'));
if (!Array.isArray(phrases) || phrases.length !== 10 || phrases.some(value =>
  typeof value !== 'string' || !value.trim() || value.length > 100 || /[\r\n\0]/.test(value)))
  throw Error('loading-text.json must contain ten short single-line English captions.');
const output = path.resolve(process.env.TS3_LOADING_OUTPUT_DIR || path.join(root, 'artifacts/loading-text'));
const s3pe = process.env.TS3_S3PE_DIR || 'C:/Program Files/s3pe';
const program = path.join(output, 'create-loading-text-package.exe');
const packageFile = path.join(output, 'TS3MultiplayerLoadingText.package');
fs.mkdirSync(output, {recursive: true});
for (const name of fs.readdirSync(s3pe).filter(name => /^s3pi\..*\.dll$/i.test(name)))
  fs.copyFileSync(path.join(s3pe, name), path.join(output, name));
const captions = path.join(output, 'captions.txt');
fs.writeFileSync(captions, phrases.join('\n') + '\n');
const build = spawnSync('C:/Windows/Microsoft.NET/Framework/v4.0.30319/csc.exe', ['/nologo', '/target:exe', `/out:${program}`,
  `/reference:${path.join(s3pe, 's3pi.Interfaces.dll')}`,
  `/reference:${path.join(s3pe, 's3pi.Package.dll')}`,
  path.join(root, 'tools/create-loading-text-package.cs')], {encoding: 'utf8', windowsHide: true});
if (build.error || build.status !== 0) throw Error(build.error?.message || build.stderr || build.stdout);
if (fs.existsSync(packageFile)) throw Error(`Existing package preserved: ${packageFile}`);
const run = spawnSync(program, [s3pe, path.resolve(gameRoot), captions, packageFile],
  {encoding: 'utf8', windowsHide: true, maxBuffer: 1024 * 1024});
if (run.error || run.status !== 0) throw Error(run.error?.message || run.stderr || run.stdout);
const sha256 = crypto.createHash('sha256').update(fs.readFileSync(packageFile)).digest('hex');
console.log(run.stdout);
console.log(`Package: ${packageFile}\nSHA-256: ${sha256}`);
